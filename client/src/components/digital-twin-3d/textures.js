import * as THREE from "three";

/**
 * Procedural textures generated via Canvas2D for realistic materials.
 * Cached so they're created once and reused.
 */

const cache = {};

function getOrCreate(key, width, height, drawFn) {
  if (cache[key]) return cache[key];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cache[key] = tex;
  return tex;
}

/** Tile floor pattern: grid of tiles with grout lines */
export function tileTexture(dark) {
  const key = `tile-${dark}`;
  return getOrCreate(key, 128, 128, (ctx, w, h) => {
    const bg = dark ? "#374151" : "#e5e7eb";
    const grout = dark ? "#1f2937" : "#cbd5e1";
    const tileA = dark ? "#3d4a5c" : "#dfe4ea";
    const tileB = dark ? "#344050" : "#e8ecf0";

    // Background = grout
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, w, h);

    const tileSize = 62;
    const gap = 4;

    // Draw 2x2 tiles with subtle variation
    const colors = [tileA, tileB, tileB, tileA];
    let ci = 0;
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        ctx.fillStyle = colors[ci++];
        ctx.fillRect(
          tx * (tileSize + gap) + gap / 2,
          ty * (tileSize + gap) + gap / 2,
          tileSize,
          tileSize
        );
      }
    }
  });
}

/** Concrete/plaster wall texture: subtle noise pattern */
export function concreteTexture(dark) {
  const key = `concrete-${dark}`;
  return getOrCreate(key, 64, 64, (ctx, w, h) => {
    const base = dark ? [90, 100, 110] : [200, 205, 210];

    const imageData = ctx.createImageData(w, h);
    const d = imageData.data;
    for (let i = 0; i < w * h; i++) {
      const noise = (Math.random() - 0.5) * 15;
      d[i * 4] = Math.max(0, Math.min(255, base[0] + noise));
      d[i * 4 + 1] = Math.max(0, Math.min(255, base[1] + noise));
      d[i * 4 + 2] = Math.max(0, Math.min(255, base[2] + noise));
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
  });
}

/** Ground/outdoor surface: subtle speckle pattern */
export function groundTexture(dark) {
  const key = `ground-${dark}`;
  return getOrCreate(key, 128, 128, (ctx, w, h) => {
    const base = dark ? "#1e293b" : "#cbd5e1";
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Speckles
    const count = 200;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random() * 2 + 0.5;
      const brightness = dark
        ? `rgba(${40 + Math.random() * 30}, ${50 + Math.random() * 30}, ${60 + Math.random() * 30}, 0.4)`
        : `rgba(${180 + Math.random() * 30}, ${185 + Math.random() * 30}, ${195 + Math.random() * 30}, 0.5)`;
      ctx.fillStyle = brightness;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
