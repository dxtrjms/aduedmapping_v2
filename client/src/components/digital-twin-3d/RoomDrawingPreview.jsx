import * as THREE from "three";

/**
 * Ghost polygon preview while drawing a room: renders lines between
 * placed points and a dashed line to cursor position.
 */
export default function RoomDrawingPreview({ drawingPoints, cursorPoint }) {
  if (drawingPoints.length === 0) return null;

  return (
    <group>
      {/* Placed vertex markers */}
      {drawingPoints.map((p, i) => (
        <mesh key={i} position={[p.x, 0.15, -p.y]}>
          <sphereGeometry args={[0.25, 12, 12]} />
          <meshStandardMaterial color="#8b5cf6" emissive="#8b5cf6" emissiveIntensity={0.6} />
        </mesh>
      ))}

      {/* Lines between placed points */}
      {drawingPoints.length > 1 && drawingPoints.map((p, i) => {
        if (i === 0) return null;
        const prev = drawingPoints[i - 1];
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx);
        const mx = (prev.x + p.x) / 2;
        const my = (prev.y + p.y) / 2;

        return (
          <mesh key={`line-${i}`} position={[mx, 0.1, -my]} rotation={[0, -angle, 0]}>
            <boxGeometry args={[len, 0.06, 0.06]} />
            <meshStandardMaterial color="#8b5cf6" emissive="#8b5cf6" emissiveIntensity={0.5} />
          </mesh>
        );
      })}

      {/* Line from last point to cursor */}
      {cursorPoint && drawingPoints.length > 0 && (() => {
        const last = drawingPoints[drawingPoints.length - 1];
        const dx = cursorPoint.x - last.x;
        const dy = cursorPoint.y - last.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const mx = (last.x + cursorPoint.x) / 2;
        const my = (last.y + cursorPoint.y) / 2;

        return (
          <mesh position={[mx, 0.1, -my]} rotation={[0, -angle, 0]}>
            <boxGeometry args={[len, 0.04, 0.04]} />
            <meshStandardMaterial color="#a78bfa" transparent opacity={0.6} />
          </mesh>
        );
      })()}

      {/* Closing line from last point to first (ghost) */}
      {cursorPoint && drawingPoints.length >= 3 && (() => {
        const first = drawingPoints[0];
        const last = drawingPoints[drawingPoints.length - 1];
        const dx = first.x - last.x;
        const dy = first.y - last.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const mx = (last.x + first.x) / 2;
        const my = (last.y + first.y) / 2;

        return (
          <mesh position={[mx, 0.1, -my]} rotation={[0, -angle, 0]}>
            <boxGeometry args={[len, 0.03, 0.03]} />
            <meshStandardMaterial color="#c4b5fd" transparent opacity={0.3} />
          </mesh>
        );
      })()}
    </group>
  );
}
