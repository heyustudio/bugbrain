import {
  BufferGeometry, CapsuleGeometry, ColorRepresentation, Group, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry, Vector3,
} from 'three';

const UP = new Vector3(0, 1, 0);

export function paint(color: ColorRepresentation, roughness = .52) {
  return new MeshStandardMaterial({ color, roughness });
}

export function flat(color: ColorRepresentation) {
  return new MeshBasicMaterial({ color });
}

export function group(parent: Object3D, x = 0, y = 0, z = 0) {
  const node = new Group();
  parent.add(node);
  node.position.set(x, y, z);
  return node;
}

export function part(parent: Object3D, geometry: BufferGeometry, material: Material,
  x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = !('isMeshBasicMaterial' in material);
  mesh.receiveShadow = mesh.castShadow;
  parent.add(mesh);
  return mesh;
}

export function oval(parent: Object3D, material: Material, x: number, y: number, z: number,
  rx: number, ry = rx, rz = rx, detail = 16) {
  const mesh = part(parent, new SphereGeometry(1, detail, Math.max(8, detail * .625)), material, x, y, z);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

// A reusable bone between two joint positions, both in the parent's space.
export function bone(parent: Object3D, material: Material, radius: number) {
  const mesh = part(parent, new CapsuleGeometry(radius, 1, 3, 8), material);
  const direction = new Vector3();
  return (a: Vector3, b: Vector3) => {
    direction.subVectors(b, a);
    mesh.position.lerpVectors(a, b, .5);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
  };
}

export function rod(parent: Object3D, material: Material, a: Vector3, b: Vector3, radius: number) {
  const mesh = part(parent, new CapsuleGeometry(radius, a.distanceTo(b), 4, 10), material);
  mesh.position.lerpVectors(a, b, .5);
  mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return mesh;
}
