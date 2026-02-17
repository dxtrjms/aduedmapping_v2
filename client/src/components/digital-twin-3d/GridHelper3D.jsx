import { useMemo } from "react";
import * as THREE from "three";

export default function GridHelper3D({ floorW, floorH, yOffset, gridSize, visible }) {
  const gridLines = useMemo(() => {
    const points = [];
    const color = new THREE.Color(0x3b82f6);

    // Vertical lines (along Z / floor Y axis)
    for (let x = 0; x <= floorW; x += gridSize) {
      points.push(new THREE.Vector3(x, 0, 0));
      points.push(new THREE.Vector3(x, 0, floorH));
    }
    // Horizontal lines (along X axis)
    for (let y = 0; y <= floorH; y += gridSize) {
      points.push(new THREE.Vector3(0, 0, y));
      points.push(new THREE.Vector3(floorW, 0, y));
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    return geometry;
  }, [floorW, floorH, gridSize]);

  if (!visible) return null;

  return (
    <lineSegments geometry={gridLines} position={[0, yOffset + 0.02, 0]}>
      <lineBasicMaterial color={0x94a3b8} transparent opacity={0.15} />
    </lineSegments>
  );
}
