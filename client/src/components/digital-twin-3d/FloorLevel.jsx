import { useMemo, useCallback } from "react";
import { Html } from "@react-three/drei";
import { useWalls } from "../../hooks/useWalls";
import { useCanvasElements } from "../../hooks/useCanvasElements";
import { useRooms } from "../../hooks/useRooms";
import { useBuildingElements } from "../../hooks/useBuildingElements";
import { useTheme } from "../../hooks/useTheme";
import FloorPlane from "./FloorPlane";
import Walls3D from "./Walls3D";
import Nodes3D from "./Nodes3D";
import Elements3D from "./Elements3D";
import RoomLabels3D from "./RoomLabels3D";
import Rooms3D from "./Rooms3D";
import BuildingElements3D from "./BuildingElements3D";
import WallDrawingPreview from "./WallDrawingPreview";
import RoomDrawingPreview from "./RoomDrawingPreview";
import MeasurementRuler from "./MeasurementRuler";
import HeatmapPillars3D from "./HeatmapPillars3D";
import useHeatmapTexture from "./useHeatmapTexture";

export default function FloorLevel({
  canvas,
  floorIndex,
  yOffset,
  allNodes,
  readings,
  sensorKey,
  heatmapConfig,
  // Editor props
  isActive,
  editorState,
  wallsHook: activeWallsHook,
  roomsHook: activeRoomsHook,
  buildingElementsHook: activeBEHook,
  nodesHook,
}) {
  const { dark } = useTheme();
  // Always fetch walls for rendering (non-active floors use their own hook)
  const ownWalls = useWalls(canvas.id);
  const { elements } = useCanvasElements(canvas.id);
  const ownRooms = useRooms(canvas.id);
  const ownBE = useBuildingElements(canvas.id);

  // Use active hooks if this is the active floor, otherwise own hooks
  const walls = isActive && activeWallsHook ? activeWallsHook.walls : ownWalls.walls;
  const rooms = isActive && activeRoomsHook ? activeRoomsHook.rooms : ownRooms.rooms;
  const buildingElements = isActive && activeBEHook ? activeBEHook.elements : ownBE.elements;

  const floorW = canvas.width || 170;
  const floorH = canvas.height || 220;
  const editorMode = editorState?.mode || "select";
  const selection = editorState?.selection;

  const floorNodes = useMemo(
    () => allNodes.filter((n) => n.canvas_id === canvas.id),
    [allNodes, canvas.id]
  );

  const heatmapResult = useHeatmapTexture(
    floorNodes,
    walls,
    readings,
    sensorKey,
    heatmapConfig,
    floorW,
    floorH
  );

  // Dim non-active floors
  const groupOpacity = isActive || !editorState ? 1 : 0.5;

  const handleSelectWall = useCallback((wallId) => {
    if (!isActive || !editorState) return;
    editorState.select("wall", wallId);
  }, [isActive, editorState]);

  const handleUpdateWall = useCallback((wallId, data) => {
    if (!isActive || !activeWallsHook) return;
    activeWallsHook.update(wallId, data);
  }, [isActive, activeWallsHook]);

  const handleSelectNode = useCallback((nodeId) => {
    if (!isActive || !editorState) return;
    editorState.select("node", nodeId);
  }, [isActive, editorState]);

  const handleUpdateNode = useCallback((nodeId, data) => {
    if (!nodesHook) return;
    nodesHook.update(nodeId, data);
  }, [nodesHook]);

  const handleSelectRoom = useCallback((roomId) => {
    if (!isActive || !editorState) return;
    editorState.select("room", roomId);
  }, [isActive, editorState]);

  const handleSelectElement = useCallback((elId) => {
    if (!isActive || !editorState) return;
    editorState.select("element", elId);
  }, [isActive, editorState]);

  return (
    <group position={[0, yOffset, 0]} scale={[1, 1, -1]}>
      {/* Floor label */}
      <Html
        position={[-3, 1.5, -floorH / 2]}
        center
        style={{ pointerEvents: "none" }}
      >
        <div className={`px-2 py-1 rounded text-xs font-bold whitespace-nowrap ${
          dark
            ? "bg-blue-900/80 text-blue-200 border border-blue-700"
            : "bg-blue-100/80 text-blue-800 border border-blue-300"
        } shadow ${isActive ? "ring-2 ring-blue-500" : ""}`}>
          {canvas.name || `Floor ${floorIndex + 1}`}
          {isActive && <span className="ml-1 text-[9px] opacity-60">(active)</span>}
        </div>
      </Html>

      <FloorPlane floorW={floorW} floorH={floorH} heatmapResult={heatmapResult} />

      <Walls3D
        walls={walls}
        wallHeight={canvas.wall_height || 3}
        yOffset={yOffset}
        selectedWallId={isActive && selection?.type === "wall" ? selection.id : null}
        onSelectWall={handleSelectWall}
        onUpdateWall={handleUpdateWall}
        editorMode={isActive ? editorMode : "select"}
      />

      <Elements3D elements={elements} />

      {/* DB rooms (colored overlays) */}
      {rooms.length > 0 && (
        <Rooms3D
          rooms={rooms}
          selectedRoomId={isActive && selection?.type === "room" ? selection.id : null}
          onSelectRoom={handleSelectRoom}
          editorMode={isActive ? editorMode : "select"}
        />
      )}

      {/* Auto-detected room labels only if no DB rooms */}
      {rooms.length === 0 && (
        <RoomLabels3D walls={walls} floorW={floorW} floorH={floorH} />
      )}

      {/* Building elements (doors, windows, stairs, elevators) */}
      {buildingElements.length > 0 && (
        <BuildingElements3D
          elements={buildingElements}
          selectedElementId={isActive && selection?.type === "element" ? selection.id : null}
          onSelectElement={handleSelectElement}
          editorMode={isActive ? editorMode : "select"}
        />
      )}

      {/* 3D heatmap pillars at sensor positions */}
      <HeatmapPillars3D
        nodes={floorNodes}
        readings={readings}
        sensorKey={sensorKey}
        heatmapConfig={heatmapConfig}
      />

      <Nodes3D
        nodes={floorNodes}
        readings={readings}
        sensorKey={sensorKey}
        yOffset={yOffset}
        selectedNodeId={isActive && selection?.type === "node" ? selection.id : null}
        onSelectNode={handleSelectNode}
        onUpdateNode={handleUpdateNode}
        editorMode={isActive ? editorMode : "select"}
      />

      {/* Drawing previews (only on active floor) */}
      {isActive && editorMode === "wall" && editorState?.drawingPoints?.length > 0 && (
        <WallDrawingPreview drawingPoints={editorState.drawingPoints} cursorPoint={editorState.cursorPoint} wallHeight={canvas.wall_height || 3} wallSubMode={editorState.wallSubMode || "line"} />
      )}

      {isActive && editorMode === "room" && editorState?.drawingPoints?.length > 0 && (
        <RoomDrawingPreview drawingPoints={editorState.drawingPoints} cursorPoint={null} />
      )}

      {isActive && editorMode === "measure" && editorState?.drawingPoints?.length >= 2 && (
        <MeasurementRuler drawingPoints={editorState.drawingPoints} />
      )}
    </group>
  );
}
