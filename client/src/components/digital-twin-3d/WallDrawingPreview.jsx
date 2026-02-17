import { useMemo } from "react";
import * as THREE from "three";

const WALL_THICKNESS = 0.4;

/**
 * Ghost wall preview while drawing: renders a semi-transparent wall
 * from placed points to cursor position. Supports multiple sub-modes.
 */
export default function WallDrawingPreview({ drawingPoints, cursorPoint, wallHeight = 3, wallSubMode = "line" }) {
  if (drawingPoints.length === 0 || !cursorPoint) return null;

  const WALL_HEIGHT = wallHeight;

  // For line mode: show single segment from last point to cursor
  if (wallSubMode === "line") {
    return <LinePreview drawingPoints={drawingPoints} cursorPoint={cursorPoint} wallHeight={WALL_HEIGHT} />;
  }

  // For polyline/polygon: show all segments + cursor segment
  if (wallSubMode === "polyline" || wallSubMode === "polygon") {
    return <PolyPreview drawingPoints={drawingPoints} cursorPoint={cursorPoint} wallHeight={WALL_HEIGHT} closed={wallSubMode === "polygon"} />;
  }

  // For arc: show 3-point arc preview
  if (wallSubMode === "arc") {
    return <ArcPreview drawingPoints={drawingPoints} cursorPoint={cursorPoint} wallHeight={WALL_HEIGHT} />;
  }

  // For bezier: show curve preview
  if (wallSubMode === "bezier") {
    return <BezierPreview drawingPoints={drawingPoints} cursorPoint={cursorPoint} wallHeight={WALL_HEIGHT} />;
  }

  return null;
}

function LinePreview({ drawingPoints, cursorPoint, wallHeight }) {
  const last = drawingPoints[drawingPoints.length - 1];
  const dx = cursorPoint.x - last.x;
  const dy = cursorPoint.y - last.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 0.01) return null;

  const angle = Math.atan2(dy, dx);
  const cx = (last.x + cursorPoint.x) / 2;
  const cy = (last.y + cursorPoint.y) / 2;

  return (
    <group>
      <group position={[cx, 0, -cy]} rotation={[0, -angle, 0]}>
        <mesh position={[0, wallHeight / 2, 0]}>
          <boxGeometry args={[length, wallHeight, WALL_THICKNESS]} />
          <meshStandardMaterial color="#3b82f6" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      </group>
      <PointMarker x={last.x} y={last.y} color="#3b82f6" size={0.3} />
      <PointMarker x={cursorPoint.x} y={cursorPoint.y} color="#60a5fa" size={0.25} opacity={0.7} />
    </group>
  );
}

function PolyPreview({ drawingPoints, cursorPoint, wallHeight, closed }) {
  const allPoints = [...drawingPoints, cursorPoint];
  return (
    <group>
      {/* Segments between placed points and cursor */}
      {allPoints.map((pt, i) => {
        if (i === 0) return null;
        const prev = allPoints[i - 1];
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const cx = (prev.x + pt.x) / 2;
        const cy = (prev.y + pt.y) / 2;
        return (
          <group key={i} position={[cx, 0, -cy]} rotation={[0, -angle, 0]}>
            <mesh position={[0, wallHeight / 2, 0]}>
              <boxGeometry args={[length, wallHeight, WALL_THICKNESS]} />
              <meshStandardMaterial color="#3b82f6" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
        );
      })}

      {/* Closing segment for polygon */}
      {closed && allPoints.length > 2 && (() => {
        const first = allPoints[0];
        const last = allPoints[allPoints.length - 1];
        const dx = first.x - last.x;
        const dy = first.y - last.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const cx = (last.x + first.x) / 2;
        const cy = (last.y + first.y) / 2;
        return (
          <group position={[cx, 0, -cy]} rotation={[0, -angle, 0]}>
            <mesh position={[0, wallHeight / 2, 0]}>
              <boxGeometry args={[length, wallHeight, WALL_THICKNESS * 0.5]} />
              <meshStandardMaterial color="#8b5cf6" transparent opacity={0.25} depthWrite={false} />
            </mesh>
          </group>
        );
      })()}

      {/* Point markers */}
      {drawingPoints.map((pt, i) => (
        <PointMarker key={i} x={pt.x} y={pt.y} color="#3b82f6" size={0.3} />
      ))}
      <PointMarker x={cursorPoint.x} y={cursorPoint.y} color="#60a5fa" size={0.25} opacity={0.7} />
    </group>
  );
}

function ArcPreview({ drawingPoints, cursorPoint, wallHeight }) {
  const allPoints = [...drawingPoints.map((p) => ({ x: p.x, y: p.y })), { x: cursorPoint.x, y: cursorPoint.y }];

  // With < 3 points, just show line segments
  if (allPoints.length < 3) {
    return (
      <group>
        {allPoints.map((pt, i) => {
          if (i === 0) return null;
          const prev = allPoints[i - 1];
          const dx = pt.x - prev.x, dy = pt.y - prev.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          if (length < 0.01) return null;
          const angle = Math.atan2(dy, dx);
          const cx = (prev.x + pt.x) / 2, cy = (prev.y + pt.y) / 2;
          return (
            <group key={i} position={[cx, 0, -cy]} rotation={[0, -angle, 0]}>
              <mesh position={[0, wallHeight / 2, 0]}>
                <boxGeometry args={[length, wallHeight, WALL_THICKNESS]} />
                <meshStandardMaterial color="#3b82f6" transparent opacity={0.35} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
        {drawingPoints.map((pt, i) => <PointMarker key={i} x={pt.x} y={pt.y} color="#3b82f6" size={0.3} />)}
        <PointMarker x={cursorPoint.x} y={cursorPoint.y} color="#60a5fa" size={0.25} opacity={0.7} />
      </group>
    );
  }

  // 3 points: show arc segments
  return <ArcSegments points={allPoints} wallHeight={wallHeight} cursorPoint={cursorPoint} drawingPoints={drawingPoints} />;
}

function ArcSegments({ points, wallHeight, cursorPoint, drawingPoints }) {
  const segments = useMemo(() => {
    const sampled = sampleArcPoints(points[0], points[1], points[2]);
    const segs = [];
    for (let i = 1; i < sampled.length; i++) {
      const prev = sampled[i - 1], curr = sampled[i];
      const dx = curr.x - prev.x, dy = curr.y - prev.y;
      const length = Math.sqrt(dx * dx + dy * dy);
      if (length < 0.001) continue;
      segs.push({ cx: (prev.x + curr.x) / 2, cy: (prev.y + curr.y) / 2, length, angle: Math.atan2(dy, dx) });
    }
    return segs;
  }, [points]);

  return (
    <group>
      {segments.map((s, i) => (
        <group key={i} position={[s.cx, 0, -s.cy]} rotation={[0, -s.angle, 0]}>
          <mesh position={[0, wallHeight / 2, 0]}>
            <boxGeometry args={[s.length, wallHeight, WALL_THICKNESS]} />
            <meshStandardMaterial color="#3b82f6" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {drawingPoints.map((pt, i) => <PointMarker key={i} x={pt.x} y={pt.y} color="#3b82f6" size={0.3} />)}
      <PointMarker x={cursorPoint.x} y={cursorPoint.y} color="#60a5fa" size={0.25} opacity={0.7} />
    </group>
  );
}

function BezierPreview({ drawingPoints, cursorPoint, wallHeight }) {
  const allPoints = [...drawingPoints.map((p) => ({ x: p.x, y: p.y })), { x: cursorPoint.x, y: cursorPoint.y }];

  // Simple: just show line segments between points
  return (
    <group>
      {allPoints.map((pt, i) => {
        if (i === 0) return null;
        const prev = allPoints[i - 1];
        const dx = pt.x - prev.x, dy = pt.y - prev.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const cx = (prev.x + pt.x) / 2, cy = (prev.y + pt.y) / 2;
        return (
          <group key={i} position={[cx, 0, -cy]} rotation={[0, -angle, 0]}>
            <mesh position={[0, wallHeight / 2, 0]}>
              <boxGeometry args={[length, wallHeight, WALL_THICKNESS]} />
              <meshStandardMaterial color="#10b981" transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      {drawingPoints.map((pt, i) => <PointMarker key={i} x={pt.x} y={pt.y} color="#10b981" size={0.3} />)}
      <PointMarker x={cursorPoint.x} y={cursorPoint.y} color="#34d399" size={0.25} opacity={0.7} />
    </group>
  );
}

function PointMarker({ x, y, color = "#3b82f6", size = 0.3, opacity = 1 }) {
  return (
    <mesh position={[x, 0.5, -y]}>
      <sphereGeometry args={[size, 12, 12]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} transparent opacity={opacity} />
    </mesh>
  );
}

// Arc sampling helper (duplicated here for preview independence)
function sampleArcPoints(p1, p2, p3, segments = 24) {
  const ax = p1.x, ay = p1.y;
  const bx = p2.x, by = p2.y;
  const cx = p3.x, cy = p3.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-10) return [p1, p2, p3];
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.sqrt((ax - ux) ** 2 + (ay - uy) ** 2);
  let a1 = Math.atan2(ay - uy, ax - ux);
  let a2 = Math.atan2(by - uy, bx - ux);
  let a3 = Math.atan2(cy - uy, cx - ux);
  let sweep = a3 - a1;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  let midAngle = a2 - a1;
  if (midAngle > Math.PI) midAngle -= 2 * Math.PI;
  if (midAngle < -Math.PI) midAngle += 2 * Math.PI;
  if ((sweep > 0 && midAngle < 0) || (sweep < 0 && midAngle > 0)) {
    sweep = sweep > 0 ? sweep - 2 * Math.PI : sweep + 2 * Math.PI;
  }
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = a1 + sweep * t;
    pts.push({ x: ux + r * Math.cos(angle), y: uy + r * Math.sin(angle) });
  }
  return pts;
}
