import { useMemo } from "react";
import * as THREE from "three";
import { computeHeatmap, valueToColor, SENSOR_TYPES } from "../../utils/heatmap";

/**
 * Produces a THREE.DataTexture from sensor readings using the same IDW
 * heatmap logic as the 2D canvas view.
 *
 * Returns { texture, min, max } or null when heatmap is disabled / no data.
 */
export default function useHeatmapTexture(
  nodes,
  walls,
  readings,
  sensorKey,
  heatmapConfig,
  floorW,
  floorH
) {
  return useMemo(() => {
    if (!sensorKey || heatmapConfig.enabled === false) return null;

    const sensorType = SENSOR_TYPES.find((s) => s.key === sensorKey);
    if (!sensorType) return null;

    // Build sources from placed nodes with readings
    const readingsMap = {};
    for (const r of readings) readingsMap[r.node_id] = r;

    const radiusMul = heatmapConfig.radiusMultiplier ?? 1;
    const sources = [];
    for (const n of nodes) {
      if (n.x == null || n.y == null) continue;
      const r = readingsMap[n.id];
      if (!r) continue;
      const val = r[sensorKey];
      if (val == null || isNaN(val)) continue;
      sources.push({
        x: n.x,
        y: n.y,
        value: val,
        radius: (n.coverage_radius ?? 30) * radiusMul,
      });
    }

    if (sources.length === 0) return null;

    const grid = computeHeatmap(sources, walls, floorW, floorH);

    // Determine min/max
    const minOverride = heatmapConfig.minOverride;
    const maxOverride = heatmapConfig.maxOverride;
    const min = minOverride !== "" && minOverride != null ? Number(minOverride) : sensorType.min;
    const max = maxOverride !== "" && maxOverride != null ? Number(maxOverride) : sensorType.max;
    const range = max - min || 1;

    // Build RGBA pixel data
    const W = floorW;
    const H = floorH;
    const data = new Uint8Array(W * H * 4);
    const opacity = heatmapConfig.opacity ?? 160;

    for (let i = 0; i < grid.length; i++) {
      const v = grid[i];
      const off = i * 4;
      if (isNaN(v)) {
        data[off] = 0;
        data[off + 1] = 0;
        data[off + 2] = 0;
        data[off + 3] = 0;
      } else {
        const t = (v - min) / range;
        const [r, g, b] = valueToColor(t);
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = opacity;
      }
    }

    const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    texture.needsUpdate = true;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    return { texture, min, max };
  }, [nodes, walls, readings, sensorKey, heatmapConfig, floorW, floorH]);
}
