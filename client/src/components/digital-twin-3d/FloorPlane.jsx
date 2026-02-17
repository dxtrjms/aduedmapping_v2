import { useMemo } from "react";
import { useTheme } from "../../hooks/useTheme";
import { tileTexture } from "./textures";
import AnimatedHeatmap from "./AnimatedHeatmap";

const SLAB_THICKNESS = 0.3;

/**
 * A realistic concrete floor slab with tile texture and animated heatmap overlay.
 */
export default function FloorPlane({ floorW, floorH, heatmapResult }) {
  const { dark } = useTheme();

  const tileTex = useMemo(() => {
    const tex = tileTexture(dark);
    // Repeat based on floor size (one tile per ~2m)
    tex.repeat.set(floorW / 4, floorH / 4);
    return tex;
  }, [dark, floorW, floorH]);

  return (
    <group>
      {/* Concrete slab body (sides visible in exploded view) */}
      <mesh
        position={[floorW / 2, -SLAB_THICKNESS / 2, -floorH / 2]}
        receiveShadow
      >
        <boxGeometry args={[floorW, SLAB_THICKNESS, floorH]} />
        <meshStandardMaterial
          color={dark ? "#374151" : "#d1d5db"}
          roughness={0.9}
          metalness={0.05}
        />
      </mesh>

      {/* Tile floor surface on top */}
      <mesh
        position={[floorW / 2, 0.005, -floorH / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[floorW, floorH]} />
        <meshStandardMaterial
          map={tileTex}
          roughness={0.7}
          metalness={0.05}
        />
      </mesh>

      {/* Animated heatmap overlay */}
      <AnimatedHeatmap heatmapResult={heatmapResult} floorW={floorW} floorH={floorH} />
    </group>
  );
}
