import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three';

type Context = CanvasRenderingContext2D;
export type Expression = 'look' | 'blink' | 'bite' | 'chew' | 'surprise' | 'brace' | 'hide' | 'grin';

function texture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function ellipse(c: Context, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function arc(c: Context, x: number, y: number, dx: number, dy: number, tx: number, ty: number, width: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(dx, dy, tx, ty);
  c.lineWidth = width;
  c.stroke();
}

// Features are painted in angular coordinates on the head mesh, so they
// turn out of sight with Ruby. No screen-space face swaps or billboarding.
function drawFace(c: Context, mood: Expression, aphid: boolean) {
  const closed = ['blink', 'chew', 'hide', 'brace', 'grin'].includes(mood);
  const wide = mood === 'surprise';
  const open = mood === 'bite' || mood === 'grin';
  c.fillStyle = aphid ? '#ffe534' : '#302b49';
  c.fillRect(0, 0, 768, 384);
  c.save();
  c.translate(384, 192);
  c.scale(384 / Math.PI, 384 / Math.PI);
  c.lineCap = 'round';
  c.strokeStyle = '#180e22';
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    const blush = c.createRadialGradient(.68, .34, .035, .68, .34, .39);
    blush.addColorStop(0, '#ff7171');
    blush.addColorStop(.38, '#ff73639f');
    blush.addColorStop(1, '#ff7c6600');
    ellipse(c, .68, .34, .4, .39, blush);
    if (closed) {
      const y = mood === 'hide' || mood === 'brace' ? .16 : -.17;
      arc(c, .19, .06, .49, y, .84, .034, .074);
      if (!aphid) arc(c, .76, .018, .92, .088, 1, -.028, .044);
    } else if (aphid) {
      ellipse(c, .49, -.012, .172, .212, '#3e1630');
      ellipse(c, .46 - side * .041, -.098, .06, .06, '#fffbe4');
    } else {
      const whites = c.createLinearGradient(0, -.47, 0, .4);
      whites.addColorStop(0, '#bbabc3');
      whites.addColorStop(.25, '#ffffff');
      whites.addColorStop(1, '#fff0e5');
      const h = wide ? .489 : .418;
      ellipse(c, .511, -.026, .373, h, whites);
      const x = .44, y = wide ? -.10 : .065;
      const iris = c.createLinearGradient(0, -.18, 0, .35);
      iris.addColorStop(0, '#0b0818');
      iris.addColorStop(.58, '#251223');
      iris.addColorStop(1, '#7b3d24');
      ellipse(c, x, y, .244, .301, iris);
      ellipse(c, x - side * .083, y - .142, .085, .086, '#ffffff');
      ellipse(c, x + side * .118, y + .037, .036, .036, '#fffaf0');
      c.beginPath();
      c.ellipse(.511, -.026, .373, h, 0, Math.PI * 1.06, Math.PI * 1.99);
      c.lineWidth = .049;
      c.stroke();
      arc(c, .855, -.178, .961, -.167, 1.022, -.303, .043);
      arc(c, .788, -.29, .9, -.278, .934, -.4, .042);
    }
    if (!aphid && mood !== 'blink') {
      const y = wide ? -.645 : -.545;
      arc(c, .32, y, .48, y - .114, .64, y - .025, .037);
    }
    c.restore();
  }
  const y = aphid ? .26 : .365;
  if (open || wide) {
    const width = wide ? .107 : .202;
    ellipse(c, 0, y + .054, width, .157, '#280d20');
    ellipse(c, 0, y + .146, width * .61, .059, '#ff7470');
  } else if (mood === 'hide' || mood === 'brace') {
    arc(c, -.1, y, 0, y - .137, .1, y, .042);
  } else {
    arc(c, -.134, y - .03, 0, y + .143, .134, y - .03, .039);
  }
  c.restore();
}

export function expressionMap(aphid = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const map = texture(canvas);
  const material = new MeshStandardMaterial({ map, roughness: .67 });
  let previous: Expression | undefined;
  function set(expression: Expression) {
    if (previous === expression) return;
    drawFace(canvas.getContext('2d')!, expression, aphid);
    previous = expression;
    map.needsUpdate = true;
  }
  set('look');
  return { material, set };
}

export function wingCases() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const c = canvas.getContext('2d')!;
  const red = c.createLinearGradient(0, 0, 0, 320);
  red.addColorStop(0, '#fa1936');
  red.addColorStop(.68, '#e40424');
  red.addColorStop(1, '#ab041a');
  c.fillStyle = red;
  c.fillRect(0, 0, 1024, 320);
  for (const side of [1, -1]) {
    for (const [u, v, r] of [[.068, .15, .073], [.23, .31, .105], [.103, .552, .134],
      [.275, .676, .148], [.165, .984, .097], [.405, .52, .116]]) {
      const x = side === 1 ? u : 1 - u;
      ellipse(c, 1024 * x, 320 * v, r * 281 / Math.max(.44, Math.sin(v * 1.675)), r * 320, '#221425');
    }
  }
  for (const offset of [0, 512, 1024]) {
    c.fillStyle = '#ff8c654f';
    c.fillRect(offset - 7, 0, 14, 320);
    c.fillStyle = '#68051b';
    c.fillRect(offset - 2.5, 0, 5, 320);
  }
  return new MeshStandardMaterial({ map: texture(canvas), roughness: .268 });
}
