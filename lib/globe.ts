import type { Anchor } from "./geography";
export type Camera = { lat: number; lon: number; zoom: number };
export const radians = Math.PI / 180;
export const wrap = (lon: number) => ((lon + 540) % 360) - 180;
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

// Orthographic projection and its inverse share the same camera. z < 0 is behind the horizon.
export function project(point: Pick<Anchor, "lat" | "lon">, camera: Camera) {
  const phi = point.lat * radians,
    theta = (point.lon - camera.lon) * radians,
    tilt = camera.lat * radians;
  const c = Math.cos(phi) * Math.cos(theta);
  return {
    x: Math.cos(phi) * Math.sin(theta) * camera.zoom,
    y: (c * Math.sin(tilt) - Math.sin(phi) * Math.cos(tilt)) * camera.zoom,
    z: c * Math.cos(tilt) + Math.sin(phi) * Math.sin(tilt),
  };
}
export function paint(canvas: HTMLCanvasElement, texture: ImageData, cam: Camera, side: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== side) canvas.width = canvas.height = side;
  const out = ctx.createImageData(side, side),
    dest = out.data,
    src = texture.data;
  const { width: w, height: h } = texture;
  const cos = Math.cos(cam.lat * radians),
    sin = Math.sin(cam.lat * radians);
  const center = (cam.lon / 360 + 0.5) * w,
    scale = w / (2 * Math.PI);
  for (let j = 0; j < side; j++) {
    const y = (1 - (2 * j + 1) / side) / cam.zoom;
    for (let i = 0; i < side; i++) {
      const x = ((2 * i + 1) / side - 1) / cam.zoom;
      const zz = 1 - x * x - y * y;
      if (zz <= 0) continue;
      const z = Math.sqrt(zz),
        lat = Math.asin(clamp(y * cos + z * sin, -1, 1)),
        lon = Math.atan2(x, z * cos - y * sin);
      const u = (w + center + lon * scale) % w | 0,
        v = clamp((h * 0.5 - lat * scale) | 0, 0, h - 1);
      const idx = (v * w + u) * 4,
        r = src[idx],
        g = src[idx + 1],
        b = src[idx + 2];
      // Translate the satellite mosaic to printed relief, preserving bathymetry and ice.
      const sea = clamp((b - r - 3) / 14, 0, 1) * clamp((b - g) / 9, 0, 1);
      const depth = Math.min(1, (b + g * 0.9) / 180);
      const relief = clamp((r + g - 140) * 0.19 + (g - src[idx + (u ? -4 : 0) + 1]) * 0.65, -54, 25);
      const high = clamp((r - g) / 35, 0, 1);
      const light = 1 - 0.22 * (1 - z) + 0.06 * y - 0.048 * x;
      const shade = ((i * 997 + j * 1777 + i * j * 367) % 29) * 0.55 - 7;
      const t = (j * side + i) * 4;
      dest[t] = ((217 + relief + 6 * high) * (1 - sea) + (119 + 64 * depth) * sea) * light + shade;
      dest[t + 1] = ((219 + relief - 8 * high) * (1 - sea) + (169 + 39 * depth) * sea) * light + shade;
      dest[t + 2] = ((196 + relief - 14 * high) * (1 - sea) + (178 + 32 * depth) * sea) * light + shade;
      dest[t + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  ctx.lineWidth = Math.max(0.55, side * 0.0008);
  ctx.strokeStyle = "rgba(28,74,75,.18)";
  ctx.beginPath();
  for (let line = 0; line < 23; line++) {
    let drawing = false;
    for (let a = -180; a <= 180; a += 2) {
      const p = project(line < 12 ? { lon: line * 30, lat: a / 2 } : { lon: a, lat: (line - 17) * 15 }, cam);
      const px = ((1 + p.x) * side) / 2,
        py = ((1 + p.y) * side) / 2;
      if (p.z >= 0) {
        if (drawing) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      drawing = p.z >= 0;
    }
  }
  ctx.stroke();
}

export function cluster(areas: Anchor[], camera: Camera, size: number, id: string) {
  const nodes = areas
    .map((a) => ({ ...a, ...project(a, camera) }))
    .filter((p) => p.z > 0.03 && Math.hypot(p.x, p.y) < 1.001)
    .sort((a, b) => Number(b.ids.includes(id)) - Number(a.ids.includes(id)));
  const placed: typeof nodes = [];
  for (const n of nodes) {
    const prev = placed.find((a) => (Math.hypot(a.x - n.x, a.y - n.y) * size) / 2 < 35);
    if (prev) prev.ids = [...prev.ids, ...n.ids];
    else placed.push(n);
  }
  return placed;
}
