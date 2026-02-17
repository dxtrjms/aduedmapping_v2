import { useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const LERP_SPEED = 3; // blend speed (higher = faster transition)

/**
 * Renders the heatmap overlay plane with smooth animated transitions
 * when sensor values update. Lerps pixel data between old and new textures.
 */
export default function AnimatedHeatmap({ heatmapResult, floorW, floorH }) {
  const meshRef = useRef();
  const materialRef = useRef();

  // Store current displayed pixel data and the target
  const currentData = useRef(null);
  const targetData = useRef(null);
  const displayTexture = useRef(null);
  const transitioning = useRef(false);

  // When heatmapResult changes, set up a transition
  useEffect(() => {
    if (!heatmapResult) {
      currentData.current = null;
      targetData.current = null;
      transitioning.current = false;
      return;
    }

    const newData = heatmapResult.texture.image.data;
    const W = heatmapResult.texture.image.width;
    const H = heatmapResult.texture.image.height;

    if (!currentData.current || currentData.current.length !== newData.length) {
      // First time or size changed - snap immediately
      currentData.current = new Uint8Array(newData);
      targetData.current = new Uint8Array(newData);
      transitioning.current = false;

      // Create display texture
      const tex = new THREE.DataTexture(
        new Uint8Array(newData),
        W, H,
        THREE.RGBAFormat
      );
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      displayTexture.current = tex;

      if (materialRef.current) {
        materialRef.current.map = tex;
        materialRef.current.needsUpdate = true;
      }
    } else {
      // Transition: copy current display as start, set new as target
      targetData.current = new Uint8Array(newData);
      transitioning.current = true;
    }
  }, [heatmapResult]);

  // Animate the transition each frame
  useFrame((_, delta) => {
    if (!transitioning.current || !currentData.current || !targetData.current || !displayTexture.current) return;

    const cur = currentData.current;
    const tgt = targetData.current;
    const display = displayTexture.current.image.data;
    const t = Math.min(1, delta * LERP_SPEED);

    let allDone = true;
    for (let i = 0; i < cur.length; i++) {
      const diff = tgt[i] - cur[i];
      if (Math.abs(diff) > 1) {
        cur[i] = cur[i] + diff * t;
        allDone = false;
      } else {
        cur[i] = tgt[i];
      }
      display[i] = Math.round(cur[i]);
    }

    displayTexture.current.needsUpdate = true;

    if (allDone) {
      transitioning.current = false;
    }
  });

  if (!heatmapResult) return null;

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[floorW / 2, 0.02, -floorH / 2]}
    >
      <planeGeometry args={[floorW, floorH]} />
      <meshBasicMaterial
        ref={materialRef}
        map={displayTexture.current || heatmapResult.texture}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
