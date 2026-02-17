import { useMemo } from "react";
import * as THREE from "three";

const ELEMENT_HEIGHT = 0.15; // thin floor markings / furniture-like

/**
 * Renders canvas elements (rect, circle, triangle) as low-profile 3D shapes
 * sitting on the floor. Text and icon elements are skipped.
 */
export default function Elements3D({ elements }) {
  return (
    <group>
      {elements.map((el) => {
        switch (el.type) {
          case "rect":
            return <RectElement key={el.id} el={el} />;
          case "circle":
            return <CircleElement key={el.id} el={el} />;
          case "triangle":
            return <TriangleElement key={el.id} el={el} />;
          default:
            return null;
        }
      })}
    </group>
  );
}

function RectElement({ el }) {
  const w = el.width || 10;
  const h = el.height || 10;
  const rotation = ((el.rotation || 0) * Math.PI) / 180;

  return (
    <mesh
      position={[el.x + w / 2, ELEMENT_HEIGHT / 2, -(el.y + h / 2)]}
      rotation={[0, -rotation, 0]}
    >
      <boxGeometry args={[w, ELEMENT_HEIGHT, h]} />
      <meshStandardMaterial
        color={el.fill_color || "#3b82f6"}
        transparent
        opacity={0.75}
        roughness={0.6}
      />
    </mesh>
  );
}

function CircleElement({ el }) {
  const r = el.radius || 5;

  return (
    <mesh position={[el.x, ELEMENT_HEIGHT / 2, -el.y]}>
      <cylinderGeometry args={[r, r, ELEMENT_HEIGHT, 32]} />
      <meshStandardMaterial
        color={el.fill_color || "#3b82f6"}
        transparent
        opacity={0.75}
        roughness={0.6}
      />
    </mesh>
  );
}

function TriangleElement({ el }) {
  const shape = useMemo(() => {
    const pts = el.points;
    if (!pts || pts.length < 3) return null;
    const s = new THREE.Shape();
    s.moveTo(pts[0].x - el.x, -(pts[0].y - el.y));
    s.lineTo(pts[1].x - el.x, -(pts[1].y - el.y));
    s.lineTo(pts[2].x - el.x, -(pts[2].y - el.y));
    s.closePath();
    return s;
  }, [el.points, el.x, el.y]);

  if (!shape) return null;

  const rotation = ((el.rotation || 0) * Math.PI) / 180;

  return (
    <mesh
      position={[el.x, ELEMENT_HEIGHT, -el.y]}
      rotation={[-Math.PI / 2, 0, -rotation]}
    >
      <extrudeGeometry args={[shape, { depth: ELEMENT_HEIGHT, bevelEnabled: false }]} />
      <meshStandardMaterial
        color={el.fill_color || "#3b82f6"}
        transparent
        opacity={0.75}
        roughness={0.6}
      />
    </mesh>
  );
}
