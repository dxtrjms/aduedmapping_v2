import { useRef, useEffect, useCallback, useMemo } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useTheme } from "../../hooks/useTheme";
import { groundTexture } from "./textures";
import FloorLevel from "./FloorLevel";
import GridHelper3D from "./GridHelper3D";

const ANIM_SPEED = 4;

function CameraMover({ controlsRef }) {
  const { camera } = useThree();
  const animating = useRef(false);
  const targetPos = useRef(new THREE.Vector3());
  const targetLookAt = useRef(new THREE.Vector3());

  useEffect(() => {
    if (controlsRef) {
      controlsRef.current._animateTo = (pos, lookAt) => {
        targetPos.current.set(pos[0], pos[1], pos[2]);
        targetLookAt.current.set(lookAt[0], lookAt[1], lookAt[2]);
        animating.current = true;
      };
    }
  }, [controlsRef]);

  useFrame((_, delta) => {
    if (!animating.current) return;
    const t = Math.min(1, delta * ANIM_SPEED);
    camera.position.lerp(targetPos.current, t);
    if (controlsRef?.current) {
      controlsRef.current.target.lerp(targetLookAt.current, t);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(targetPos.current) < 0.5) {
      camera.position.copy(targetPos.current);
      if (controlsRef?.current) {
        controlsRef.current.target.copy(targetLookAt.current);
        controlsRef.current.update();
      }
      animating.current = false;
    }
  });

  return null;
}

/**
 * Invisible interaction plane for raycasting click-to-draw at the active floor's Y offset.
 */
function InteractionPlane({ yOffset, floorW, floorH, editorMode, snap, onFloorClick, onDoubleClick, onPointerMove }) {
  const planeRef = useRef();

  const handleClick = useCallback((e) => {
    if (editorMode === "select") return;
    e.stopPropagation();
    const point = e.point;
    const floorX = snap(point.x);
    const floorY = snap(point.z);
    onFloorClick({ x: floorX, y: floorY, worldX: point.x, worldY: point.y, worldZ: point.z });
  }, [editorMode, snap, onFloorClick]);

  const handleDoubleClick = useCallback((e) => {
    if (editorMode !== "room" && editorMode !== "wall") return;
    e.stopPropagation();
    onDoubleClick?.();
  }, [editorMode, onDoubleClick]);

  const handlePointerMove = useCallback((e) => {
    if (editorMode === "select" || !onPointerMove) return;
    const point = e.point;
    const floorX = snap(point.x);
    const floorY = snap(point.z);
    onPointerMove({ x: floorX, y: floorY });
  }, [editorMode, snap, onPointerMove]);

  // visible must stay true for raycasting to work — use fully transparent material
  return (
    <mesh
      ref={planeRef}
      position={[floorW / 2, yOffset + 0.01, floorH / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerMove={handlePointerMove}
    >
      <planeGeometry args={[floorW * 1.5, floorH * 1.5]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

export default function SceneCanvas({
  canvases,
  visibleCanvasIds,
  allNodes,
  readings,
  sensorKey,
  heatmapConfig,
  floorSpacing,
  cameraPreset,
  onPresetApplied,
  // Editor props
  editorState,
  wallsHooks,
  roomsHooks,
  buildingElementsHooks,
  nodesHook,
  onFloorClick,
  onDoubleClickFloor,
  onCursorMove,
  shadowConfig,
}) {
  const { dark } = useTheme();
  const controlsRef = useRef();

  const editorMode = editorState?.mode || "select";
  const activeFloorId = editorState?.activeFloorId;
  const isDrawMode = editorMode !== "select";

  let maxW = 170, maxH = 220;
  for (const c of canvases) {
    if (c.width > maxW) maxW = c.width;
    if (c.height > maxH) maxH = c.height;
  }

  const centerX = maxW / 2;
  const FLOOR_HEIGHT_REAL = 3.3;
  const totalBuildingHeight = (visibleCanvasIds.length - 1) * floorSpacing + FLOOR_HEIGHT_REAL;
  const centerY = totalBuildingHeight / 2;
  const centerZ = maxH / 2;
  const maxDim = Math.max(maxW, maxH);

  // Find active floor's Y offset
  const activeFloorIndex = visibleCanvasIds.indexOf(activeFloorId);
  const activeFloorY = activeFloorIndex >= 0 ? activeFloorIndex * floorSpacing : 0;
  const activeCanvas = canvases.find((c) => c.id === activeFloorId);

  useEffect(() => {
    if (!cameraPreset || !controlsRef.current?._animateTo) return;
    const lookAt = [centerX, centerY, centerZ];
    let pos;
    switch (cameraPreset) {
      case "top":
        pos = [centerX, maxDim * 1.4 + centerY, centerZ + 0.1];
        break;
      case "front":
        pos = [centerX, centerY, centerZ + maxDim * 1.2];
        break;
      case "isometric":
        pos = [centerX + maxDim * 0.6, centerY + maxDim * 0.7, centerZ + maxDim * 0.6];
        break;
      case "perspective":
      default:
        pos = [centerX + maxDim * 0.5, centerY + maxDim * 0.6, centerZ + maxDim * 0.7];
        break;
    }
    controlsRef.current._animateTo(pos, lookAt);
    onPresetApplied?.();
  }, [cameraPreset, centerX, centerY, centerZ, maxDim, onPresetApplied]);

  const groundTex = groundTexture(dark);
  groundTex.repeat.set(maxW / 8, maxH / 8);

  const shadowMapSize = Math.min(2048, maxDim * 8);
  const shadowsEnabled = shadowConfig?.enabled !== false;
  const shadowIntensity = shadowConfig?.intensity ?? 1.0;
  const ambientLevel = shadowConfig?.ambientLevel ?? (dark ? 0.45 : 0.6);

  return (
    <Canvas
      shadows={shadowsEnabled}
      camera={{
        position: [centerX + maxDim * 0.5, centerY + maxDim * 0.6, centerZ + maxDim * 0.7],
        fov: 45,
        near: 0.1,
        far: 5000,
      }}
      style={{ background: dark ? "#0f172a" : "#f1f5f9" }}
    >
      <ambientLight intensity={ambientLevel} />
      <directionalLight
        position={[maxW * 0.8, totalBuildingHeight + 80, maxH * 0.3]}
        intensity={(dark ? 0.8 : 1.0) * shadowIntensity}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-maxW}
        shadow-camera-right={maxW}
        shadow-camera-top={maxH}
        shadow-camera-bottom={-maxH}
        shadow-camera-near={1}
        shadow-camera-far={maxDim * 4}
        shadow-bias={-0.001}
      />
      <directionalLight
        position={[-maxW * 0.5, totalBuildingHeight + 50, maxH * 0.5]}
        intensity={dark ? 0.2 : 0.3}
      />
      <directionalLight
        position={[maxW / 2, -20, maxH / 2]}
        intensity={0.12}
      />

      <OrbitControls
        ref={controlsRef}
        target={[centerX, centerY, centerZ]}
        maxPolarAngle={Math.PI / 2 - 0.02}
        minDistance={5}
        maxDistance={maxDim * 3}
        enableDamping
        dampingFactor={0.1}
        enabled={!isDrawMode}
      />

      <CameraMover controlsRef={controlsRef} />

      {/* Ground plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centerX, -0.35, centerZ]}
        receiveShadow
      >
        <planeGeometry args={[maxW * 2.5, maxH * 2.5]} />
        <meshStandardMaterial
          map={groundTex}
          color={dark ? "#1e293b" : "#cbd5e1"}
          roughness={0.95}
        />
      </mesh>

      {/* Grid helper at active floor */}
      {editorState?.showGrid && activeCanvas && (
        <GridHelper3D
          floorW={activeCanvas.width || maxW}
          floorH={activeCanvas.height || maxH}
          yOffset={activeFloorY}
          gridSize={editorState.gridSize}
          visible={true}
        />
      )}

      {/* Interaction plane at active floor for drawing */}
      {activeCanvas && onFloorClick && (
        <InteractionPlane
          yOffset={activeFloorY}
          floorW={activeCanvas.width || maxW}
          floorH={activeCanvas.height || maxH}
          editorMode={editorMode}
          snap={editorState?.snap || ((v) => v)}
          onFloorClick={onFloorClick}
          onDoubleClick={onDoubleClickFloor}
          onPointerMove={onCursorMove}
        />
      )}

      {/* Render each visible floor */}
      {visibleCanvasIds.map((canvasId, i) => {
        const canvas = canvases.find((c) => c.id === canvasId);
        if (!canvas) return null;
        const isActive = canvasId === activeFloorId;
        return (
          <FloorLevel
            key={canvas.id}
            canvas={canvas}
            floorIndex={i}
            yOffset={i * floorSpacing}
            allNodes={allNodes}
            readings={readings}
            sensorKey={sensorKey}
            heatmapConfig={heatmapConfig}
            // Editor props
            isActive={isActive}
            editorState={editorState}
            wallsHook={isActive ? wallsHooks?.[canvasId] : undefined}
            roomsHook={isActive ? roomsHooks?.[canvasId] : undefined}
            buildingElementsHook={isActive ? buildingElementsHooks?.[canvasId] : undefined}
            nodesHook={nodesHook}
          />
        );
      })}
    </Canvas>
  );
}
