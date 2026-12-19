import * as T from 'three';
type Bend = (x: number, y: number, z: number, index: number, positions: T.BufferAttribute) => void;
type Part = T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial> & { bend: (fn: Bend) => void };
export function sheet(w: number, h: number) {
  let a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a.getContext('2d')!;
}
export const tex = (canvas: HTMLCanvasElement) => {
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
};
export function part(
  parent: T.Object3D,
  map: T.CanvasTexture,
  order: number,
  bounds: number[],
  pivot: number[],
  depth: number,
  detail = 14,
) {
  const [x, y, width, height] = bounds,
    [ox, oy] = pivot;
  const geom = new T.PlaneGeometry(width, height, detail, detail),
    pos = geom.attributes.position as T.BufferAttribute,
    uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      px = x + width * u,
      py = y + height * v;
    uv.setXY(i, u, 1 - v);
    pos.setXYZ(
      i,
      px - ox,
      py - oy,
      depth * Math.sqrt(Math.max(0, 1 - ((u - 0.5) * 1.88) ** 2 - ((v - 0.5) * 1.88) ** 2)),
    );
  }
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    forceSinglePass: true,
  });
  const obj = new T.Mesh(geom, mat) as Part;
  obj.renderOrder = order;
  obj.frustumCulled = false;
  parent.add(obj);
  const base = pos.array.slice();
  pos.setUsage(T.DynamicDrawUsage);
  obj.bend = (fn) => {
    for (let i = 0; i < pos.count; i++) {
      const j = i * 3;
      fn(base[j], base[j + 1], base[j + 2], i, pos);
    }
    pos.needsUpdate = true;
  };
  return obj;
}
