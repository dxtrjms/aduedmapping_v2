import { useMemo, useState, useCallback } from "react";
import { useThree } from "@react-three/fiber";
import { useTheme } from "../../hooks/useTheme";
import { concreteTexture } from "./textures";
import * as THREE from "three";

const DEFAULT_WALL_HEIGHT = 3;
const WALL_THICKNESS = 0.4;

/**
 * Compute arc center and radius from 3 points.
 * Returns { cx, cy, r } or null if points are collinear.
 */
function arcFrom3Points(p1, p2, p3) {
  const ax = p1.x, ay = p1.y;
  const bx = p2.x, by = p2.y;
  const cx = p3.x, cy = p3.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-10) return null;
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.sqrt((ax - ux) ** 2 + (ay - uy) ** 2);
  return { cx: ux, cy: uy, r };
}

/**
 * Sample an arc through 3 points into line segments.
 */
function sampleArc(p1, p2, p3, segments = 32) {
  const arc = arcFrom3Points(p1, p2, p3);
  if (!arc) return [p1, p2, p3]; // fallback to straight lines
  const { cx, cy, r } = arc;
  let a1 = Math.atan2(p1.y - cy, p1.x - cx);
  let a2 = Math.atan2(p2.y - cy, p2.x - cx);
  let a3 = Math.atan2(p3.y - cy, p3.x - cx);
  // Determine sweep direction: p2 must be between p1 and p3
  let sweep = a3 - a1;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep < -Math.PI) sweep += 2 * Math.PI;
  // Check if midpoint is on the correct arc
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
    pts.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
  }
  return pts;
}

/**
 * Sample a bezier curve into line segments.
 * Points: [{x, y, cp1x, cp1y}, {x, y, cp2x, cp2y}, ...]
 */
function sampleBezier(points, segmentsPerCurve = 16) {
  if (points.length < 2) return points;
  const pts = [{ x: points[0].x, y: points[0].y }];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cp1x = p0.cp1x ?? (p0.x + (p1.x - p0.x) / 3);
    const cp1y = p0.cp1y ?? (p0.y + (p1.y - p0.y) / 3);
    const cp2x = p1.cp2x ?? (p0.x + 2 * (p1.x - p0.x) / 3);
    const cp2y = p1.cp2y ?? (p0.y + 2 * (p1.y - p0.y) / 3);
    for (let j = 1; j <= segmentsPerCurve; j++) {
      const t = j / segmentsPerCurve;
      const mt = 1 - t;
      const x = mt * mt * mt * p0.x + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * p1.x;
      const y = mt * mt * mt * p0.y + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * p1.y;
      pts.push({ x, y });
    }
  }
  return pts;
}

/**
 * Build a THREE.Shape representing a thick ribbon along a path centerline.
 * Shape coords are in floor space (x, y) where y will be negated for 3D.
 */
function buildWallShapeFromPath(pathPoints, thickness, closed = false) {
  if (pathPoints.length < 2) return null;
  const half = thickness / 2;
  const left = [];
  const right = [];

  for (let i = 0; i < pathPoints.length; i++) {
    const prev = pathPoints[i - 1];
    const curr = pathPoints[i];
    const next = pathPoints[i + 1];

    let nx, ny;
    if (prev && next) {
      // Average of normals at this point
      const dx1 = curr.x - prev.x, dy1 = curr.y - prev.y;
      const dx2 = next.x - curr.x, dy2 = next.y - curr.y;
      const l1 = Math.sqrt(dx1 * dx1 + dy1 * dy1) || 1;
      const l2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
      nx = -(dy1 / l1 + dy2 / l2) / 2;
      ny = (dx1 / l1 + dx2 / l2) / 2;
    } else if (next) {
      const dx = next.x - curr.x, dy = next.y - curr.y;
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / l;
      ny = dx / l;
    } else if (prev) {
      const dx = curr.x - prev.x, dy = curr.y - prev.y;
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / l;
      ny = dx / l;
    } else {
      nx = 0; ny = 1;
    }

    const nl = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= nl;
    ny /= nl;

    left.push({ x: curr.x + nx * half, y: curr.y + ny * half });
    right.push({ x: curr.x - nx * half, y: curr.y - ny * half });
  }

  // Build shape: left side forward, right side backward
  const shape = new THREE.Shape();
  // Use (x, -y) since rotation [-PI/2, 0, 0] maps shape Y to -Z
  shape.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) {
    shape.lineTo(left[i].x, left[i].y);
  }
  if (closed) {
    shape.lineTo(left[0].x, left[0].y);
    shape.lineTo(right[0].x, right[0].y);
  }
  for (let i = right.length - 1; i >= 0; i--) {
    shape.lineTo(right[i].x, right[i].y);
  }
  shape.closePath();

  return shape;
}

export default function Walls3D({
  walls,
  wallHeight: WALL_HEIGHT = DEFAULT_WALL_HEIGHT,
  yOffset = 0,
  selectedWallId,
  onSelectWall,
  onUpdateWall,
  editorMode,
}) {
  const { dark } = useTheme();
  const [dragging, setDragging] = useState(null);
  const { raycaster, camera, gl } = useThree();
  const floorPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -yOffset), [yOffset]);

  const wallTex = useMemo(() => {
    const tex = concreteTexture(dark);
    tex.repeat.set(2, 2);
    return tex;
  }, [dark]);

  // Separate line walls from non-line walls
  const lineWalls = useMemo(() => {
    return walls
      .filter((w) => !w.type || w.type === "line")
      .map((w) => {
        const dx = w.x2 - w.x1;
        const dy = w.y2 - w.y1;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 0.01) return null;
        const angle = Math.atan2(dy, dx);
        const cx = (w.x1 + w.x2) / 2;
        const cy = (w.y1 + w.y2) / 2;
        return { id: w.id, cx, cy, length, angle, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 };
      })
      .filter(Boolean);
  }, [walls]);

  const shapeWalls = useMemo(() => {
    return walls
      .filter((w) => w.type && w.type !== "line" && Array.isArray(w.points) && w.points.length >= 2)
      .map((w) => {
        let pathPoints;
        const closed = w.type === "polygon";
        if (w.type === "polygon" || w.type === "polyline") {
          pathPoints = w.points;
        } else if (w.type === "arc" && w.points.length === 3) {
          pathPoints = sampleArc(w.points[0], w.points[1], w.points[2]);
        } else if (w.type === "bezier") {
          pathPoints = sampleBezier(w.points);
        } else {
          return null;
        }
        const shape = buildWallShapeFromPath(pathPoints, WALL_THICKNESS, closed);
        if (!shape) return null;
        return { id: w.id, type: w.type, shape, points: w.points };
      })
      .filter(Boolean);
  }, [walls]);

  const capColor = dark ? "#9ca3af" : "#e5e7eb";
  const selectedColor = "#3b82f6";
  const handleColor = "#f59e0b";

  const handleWallClick = useCallback((e, wallId) => {
    if (editorMode !== "select" && editorMode !== "delete") return;
    e.stopPropagation();
    onSelectWall?.(wallId);
  }, [editorMode, onSelectWall]);

  const handleEndpointDown = useCallback((e, wallId, endpoint) => {
    if (editorMode !== "select") return;
    e.stopPropagation();
    setDragging({ wallId, endpoint });

    const onMove = (moveEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((moveEvent.clientX - rect.left) / rect.width) * 2 - 1,
        -((moveEvent.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(mouse, camera);
      const intersect = new THREE.Vector3();
      raycaster.ray.intersectPlane(floorPlane, intersect);
      if (!intersect) return;

      const wall = walls.find((w) => w.id === wallId);
      if (!wall) return;

      const newX = Math.round(intersect.x * 2) / 2;
      const newY = Math.round(intersect.z * 2) / 2;

      if (endpoint === "start") {
        onUpdateWall?.(wallId, { x1: newX, y1: newY, x2: wall.x2, y2: wall.y2 });
      } else {
        onUpdateWall?.(wallId, { x1: wall.x1, y1: wall.y1, x2: newX, y2: newY });
      }
    };

    const onUp = () => {
      setDragging(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [editorMode, walls, raycaster, camera, gl, floorPlane, onUpdateWall]);

  return (
    <group>
      {/* Line walls (box geometry) */}
      {lineWalls.map((w) => {
        const isSelected = w.id === selectedWallId;
        const wallColor = isSelected
          ? selectedColor
          : dark ? "#7a8494" : "#d8dce2";

        return (
          <group key={w.id}>
            <group position={[w.cx, 0, -w.cy]} rotation={[0, -w.angle, 0]}>
              <mesh
                position={[0, WALL_HEIGHT / 2, 0]}
                castShadow
                receiveShadow
                onClick={(e) => handleWallClick(e, w.id)}
              >
                <boxGeometry args={[w.length, WALL_HEIGHT, WALL_THICKNESS]} />
                <meshStandardMaterial
                  map={isSelected ? undefined : wallTex}
                  color={wallColor}
                  roughness={0.85}
                  metalness={0.02}
                  emissive={isSelected ? selectedColor : "#000000"}
                  emissiveIntensity={isSelected ? 0.15 : 0}
                />
              </mesh>
              <mesh position={[0, WALL_HEIGHT, 0]} castShadow>
                <boxGeometry args={[w.length + 0.1, 0.08, WALL_THICKNESS + 0.1]} />
                <meshStandardMaterial color={isSelected ? selectedColor : capColor} roughness={0.7} metalness={0.1} />
              </mesh>
            </group>

            {isSelected && editorMode === "select" && (
              <>
                <mesh
                  position={[w.x1, WALL_HEIGHT / 2, -w.y1]}
                  onPointerDown={(e) => handleEndpointDown(e, w.id, "start")}
                >
                  <sphereGeometry args={[0.5, 12, 12]} />
                  <meshStandardMaterial
                    color={handleColor}
                    emissive={handleColor}
                    emissiveIntensity={0.6}
                    transparent
                    opacity={0.8}
                  />
                </mesh>
                <mesh
                  position={[w.x2, WALL_HEIGHT / 2, -w.y2]}
                  onPointerDown={(e) => handleEndpointDown(e, w.id, "end")}
                >
                  <sphereGeometry args={[0.5, 12, 12]} />
                  <meshStandardMaterial
                    color={handleColor}
                    emissive={handleColor}
                    emissiveIntensity={0.6}
                    transparent
                    opacity={0.8}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}

      {/* Shape walls (extruded geometry) */}
      {shapeWalls.map((w) => {
        const isSelected = w.id === selectedWallId;
        const wallColor = isSelected
          ? selectedColor
          : dark ? "#7a8494" : "#d8dce2";

        return (
          <group key={w.id}>
            <mesh
              position={[0, 0, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              castShadow
              receiveShadow
              onClick={(e) => handleWallClick(e, w.id)}
            >
              <extrudeGeometry args={[w.shape, { depth: WALL_HEIGHT, bevelEnabled: false }]} />
              <meshStandardMaterial
                map={isSelected ? undefined : wallTex}
                color={wallColor}
                roughness={0.85}
                metalness={0.02}
                emissive={isSelected ? selectedColor : "#000000"}
                emissiveIntensity={isSelected ? 0.15 : 0}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
