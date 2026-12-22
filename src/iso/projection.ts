import { OrthographicCamera, Vector3 } from 'three';
import { Terrain } from '../game/terrain';
import type { GridPoint } from '../game/types';

export interface Point { x: number; y: number }

// Ground coordinates map directly to the XZ plane. Elevation is in cell
// units, never screen pixels. The same transform works for fractional poses.
export function worldPoint(p: GridPoint, elevation = 0) {
  return new Vector3(p.gx, elevation, p.gy);
}

export function footprint(terrain: Terrain) {
  const sites: GridPoint[] = [...terrain.cells.values()];
  const alongX = sites.every(p => p.gy === sites[0].gy);
  const alongZ = sites.every(p => p.gx === sites[0].gx);
  const yaw = alongX ? .52 : alongZ ? 1.05 : Math.PI / 4;
  return { yaw, sites, straight: alongX || alongZ };
}

export function frameTerrain(terrain: Terrain, width: number, height: number, foreground = 0) {
  const { sites, yaw, straight } = footprint(terrain);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const across = (p: GridPoint) => p.gx * cos - p.gy * sin;
  const deep = (p: GridPoint) => p.gx * sin + p.gy * cos;
  const left = Math.min(...sites.map(across)), right = Math.max(...sites.map(across));
  const back = Math.min(...sites.map(deep)), front = Math.max(...sites.map(deep));
  const trunkRoom = .86;
  const horizontal = right - left + 1.72 + trunkRoom;
  const topRoom = Math.min(86, Math.max(20, height * .13));
  // Leave room below the last branch for a one-line tip. Keep this gap
  // while playing so dismissing the tip never moves the route.
  const bottomRoom = Math.min(54, height * .12);
  const available = Math.max(1, height - topRoom - bottomRoom);
  const slope = (available * horizontal / width - 1.36) / Math.max(1, front - back + .8);
  const elevation = Math.asin(Math.max(straight ? .26 : .34, Math.min(.74, slope)));
  const vertical = (front - back + .85) * Math.sin(elevation) + 1.48 * Math.cos(elevation);
  const unit = Math.min(width * .96 / horizontal, available * .99 / vertical, height * .42);

  // Extra space below the camera lets the trunk reach behind the controls.
  // It doesn't change the fitted view or the pixel positions of the path.
  const canvasHeight = height + foreground;
  const centerY = topRoom + available / 2;
  const camera = new OrthographicCamera(-width / (2 * unit), width / (2 * unit),
    centerY / unit, (centerY - canvasHeight) / unit, .01, 2 * (horizontal + vertical + 20));
  const midX = (left + right - trunkRoom) / 2, midZ = (back + front) / 2;
  const center = new Vector3(midX * cos + midZ * sin, .18, midZ * cos - midX * sin);
  camera.position.set(sin * Math.cos(elevation), Math.sin(elevation), cos * Math.cos(elevation))
    .multiplyScalar(horizontal + vertical + 20).add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();

  function project(p: GridPoint, altitude = 0): Point {
    const pos = worldPoint(p, altitude).project(camera);
    return { x: width * (1 + pos.x) / 2, y: canvasHeight * (1 - pos.y) / 2 };
  }

  function unproject(p: Point, altitude = 0): GridPoint {
    const pos = new Vector3(2 * p.x / width - 1, 1 - 2 * p.y / canvasHeight, 0).unproject(camera);
    const ray = camera.getWorldDirection(new Vector3());
    pos.addScaledVector(ray, (altitude - pos.y) / ray.y);
    return { gx: pos.x, gy: pos.z };
  }

  return { camera, unit, width, height, yaw, elevation, project, unproject };
}

export type View = ReturnType<typeof frameTerrain>;
