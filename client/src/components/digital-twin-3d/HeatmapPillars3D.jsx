import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { useTheme } from "../../hooks/useTheme";
import { SENSOR_TYPES, valueToColor } from "../../utils/heatmap";
import * as THREE from "three";

const PILLAR_RADIUS = 0.6;
const MAX_PILLAR_HEIGHT = 6;
const MIN_PILLAR_HEIGHT = 0.5;

/**
 * Renders 3D heatmap pillars/columns at each sensor node position.
 * Height and color represent the sensor value — taller + redder = higher value.
 */
export default function HeatmapPillars3D({ nodes, readings, sensorKey, heatmapConfig }) {
  const { dark } = useTheme();

  const sensorType = SENSOR_TYPES.find((s) => s.key === sensorKey);
  if (!sensorKey || !sensorType || heatmapConfig?.enabled === false || !heatmapConfig?.pillars3d) return null;

  const readingsMap = {};
  for (const r of readings) readingsMap[r.node_id] = r;

  const minOverride = heatmapConfig.minOverride;
  const maxOverride = heatmapConfig.maxOverride;
  const min = minOverride !== "" && minOverride != null ? Number(minOverride) : sensorType.min;
  const max = maxOverride !== "" && maxOverride != null ? Number(maxOverride) : sensorType.max;
  const range = max - min || 1;

  const pillarOpacity = (heatmapConfig.pillarOpacity ?? 180) / 255;

  const pillars = [];
  for (const node of nodes) {
    if (node.x == null || node.y == null) continue;
    const reading = readingsMap[node.id];
    if (!reading) continue;
    const value = reading[sensorKey];
    if (value == null || isNaN(value)) continue;

    const t = Math.max(0, Math.min(1, (value - min) / range));
    const [r, g, b] = valueToColor(t);
    const color = new THREE.Color(`rgb(${r},${g},${b})`);
    const height = MIN_PILLAR_HEIGHT + t * (MAX_PILLAR_HEIGHT - MIN_PILLAR_HEIGHT);

    pillars.push({
      id: node.id,
      x: node.x,
      y: node.y,
      value,
      t,
      color,
      height,
      name: node.name,
    });
  }

  if (pillars.length === 0) return null;

  return (
    <group>
      {pillars.map((p) => (
        <group key={p.id} position={[p.x, 0, -p.y]}>
          {/* Main pillar cylinder */}
          <mesh position={[0, p.height / 2, 0]} castShadow>
            <cylinderGeometry args={[PILLAR_RADIUS, PILLAR_RADIUS * 0.8, p.height, 16]} />
            <meshStandardMaterial
              color={p.color}
              transparent
              opacity={pillarOpacity}
              emissive={p.color}
              emissiveIntensity={0.3}
              roughness={0.4}
              metalness={0.1}
            />
          </mesh>

          {/* Glowing top cap */}
          <mesh position={[0, p.height, 0]}>
            <sphereGeometry args={[PILLAR_RADIUS * 1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color={p.color}
              emissive={p.color}
              emissiveIntensity={0.6}
              transparent
              opacity={pillarOpacity * 0.9}
            />
          </mesh>

          {/* Ground ring */}
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[PILLAR_RADIUS * 0.5, PILLAR_RADIUS * 1.3, 24]} />
            <meshStandardMaterial
              color={p.color}
              emissive={p.color}
              emissiveIntensity={0.4}
              transparent
              opacity={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Value label */}
          <Html
            position={[0, p.height + 1, 0]}
            center
            style={{ pointerEvents: "none" }}
          >
            <div className={`px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shadow-lg ${
              dark
                ? "bg-gray-900/90 text-gray-100 border border-gray-600"
                : "bg-white/90 text-gray-900 border border-gray-300"
            }`}>
              {Number(p.value).toFixed(1)}{sensorType.unit}
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
