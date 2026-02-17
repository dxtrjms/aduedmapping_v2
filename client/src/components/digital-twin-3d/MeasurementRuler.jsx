import { Html } from "@react-three/drei";

export default function MeasurementRuler({ drawingPoints }) {
  if (drawingPoints.length < 2) return null;

  const a = drawingPoints[0];
  const b = drawingPoints[1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;

  return (
    <group>
      {/* Ruler line */}
      <mesh position={[mx, 0.3, -my]} rotation={[0, -angle, 0]}>
        <boxGeometry args={[distance, 0.08, 0.08]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.6} />
      </mesh>

      {/* Start point */}
      <mesh position={[a.x, 0.3, -a.y]}>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.5} />
      </mesh>

      {/* End point */}
      <mesh position={[b.x, 0.3, -b.y]}>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.5} />
      </mesh>

      {/* Distance label */}
      <Html position={[mx, 1.0, -my]} center style={{ pointerEvents: "none" }}>
        <div className="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold shadow-lg whitespace-nowrap">
          {distance.toFixed(2)}m
        </div>
      </Html>
    </group>
  );
}
