import { useState, useMemo, useCallback, useEffect } from "react";
import { useNodes } from "../hooks/useNodes";
import { useCanvases } from "../hooks/useCanvases";
import { useLatestReadings } from "../hooks/useLatestReadings";
import { useWalls } from "../hooks/useWalls";
import { useRooms } from "../hooks/useRooms";
import { useBuildingElements } from "../hooks/useBuildingElements";
import { SENSOR_TYPES } from "../utils/heatmap";
import SceneCanvas from "../components/digital-twin-3d/SceneCanvas";
import EditorToolbar3D from "../components/digital-twin-3d/EditorToolbar3D";
import FloorManagerPanel from "../components/digital-twin-3d/FloorManagerPanel";
import PropertiesPanel3D from "../components/digital-twin-3d/PropertiesPanel3D";
import SelectionSystem from "../components/digital-twin-3d/SelectionSystem";
import { useEditorState } from "../components/digital-twin-3d/useEditorState";

const DEFAULT_SPACING = 8;

export default function DigitalTwin3DPage() {
  const { nodes, update: updateNode, remove: removeNode } = useNodes();
  const { canvases, create: createCanvas, update: updateCanvas, remove: removeCanvas, reorder: reorderCanvases, copy: copyCanvas } = useCanvases();
  const { readings } = useLatestReadings();

  const editor = useEditorState();

  const [floorSpacing, setFloorSpacing] = useState(DEFAULT_SPACING);
  const [sensorKey, setSensorKey] = useState("temperature_c");
  const [cameraPreset, setCameraPreset] = useState(null);
  const [heatmapConfig, setHeatmapConfig] = useState({
    enabled: true,
    opacity: 160,
    power: 2,
    radiusMultiplier: 1,
    minOverride: "",
    maxOverride: "",
    pillars3d: false,
    pillarOpacity: 180,
  });
  const [shadowConfig, setShadowConfig] = useState({
    enabled: true,
    intensity: 0.7,
    ambientLevel: 0.6,
  });

  // Auto-select first floor when canvases load
  useEffect(() => {
    if (canvases.length > 0 && !editor.activeFloorId) {
      editor.setActiveFloorId(canvases[0].id);
    }
  }, [canvases, editor.activeFloorId]);

  // Hooks for active floor data
  const activeWalls = useWalls(editor.activeFloorId);
  const activeRooms = useRooms(editor.activeFloorId);
  const activeBuildingElements = useBuildingElements(editor.activeFloorId);

  const sensorType = SENSOR_TYPES.find((s) => s.key === sensorKey);

  const visibleCanvasIds = useMemo(() => {
    return canvases.map((c) => c.id);
  }, [canvases]);

  const handlePresetApplied = useCallback(() => setCameraPreset(null), []);

  // Build per-canvas hooks maps for SceneCanvas
  const wallsHooks = useMemo(() => {
    if (!editor.activeFloorId) return {};
    return { [editor.activeFloorId]: activeWalls };
  }, [editor.activeFloorId, activeWalls]);

  const roomsHooks = useMemo(() => {
    if (!editor.activeFloorId) return {};
    return { [editor.activeFloorId]: activeRooms };
  }, [editor.activeFloorId, activeRooms]);

  const buildingElementsHooks = useMemo(() => {
    if (!editor.activeFloorId) return {};
    return { [editor.activeFloorId]: activeBuildingElements };
  }, [editor.activeFloorId, activeBuildingElements]);

  const nodesHook = useMemo(() => ({
    nodes,
    update: updateNode,
    remove: removeNode,
  }), [nodes, updateNode, removeNode]);

  // Complete a multi-point wall (polygon/polyline/bezier)
  const handleCompleteWall = useCallback(() => {
    const { drawingPoints, wallSubMode } = editor;
    if (wallSubMode === "polyline" && drawingPoints.length >= 2) {
      activeWalls.create({
        type: "polyline",
        points: drawingPoints.map((p) => ({ x: p.x, y: p.y })),
      });
      editor.pushUndo({ type: "wall_create" });
      editor.clearDrawing();
    } else if (wallSubMode === "polygon" && drawingPoints.length >= 3) {
      activeWalls.create({
        type: "polygon",
        points: drawingPoints.map((p) => ({ x: p.x, y: p.y })),
      });
      editor.pushUndo({ type: "wall_create" });
      editor.clearDrawing();
    } else if (wallSubMode === "bezier" && drawingPoints.length >= 2) {
      activeWalls.create({
        type: "bezier",
        points: drawingPoints.map((p) => ({ x: p.x, y: p.y })),
      });
      editor.pushUndo({ type: "wall_create" });
      editor.clearDrawing();
    }
  }, [editor, activeWalls]);

  // Floor click handler for drawing tools
  const handleFloorClick = useCallback((point) => {
    const { mode, drawingPoints, wallSubMode } = editor;

    if (mode === "wall") {
      if (wallSubMode === "line") {
        // Line mode: 2-click chain
        if (drawingPoints.length === 0) {
          editor.addDrawingPoint(point);
        } else {
          const prev = drawingPoints[drawingPoints.length - 1];
          activeWalls.create({ x1: prev.x, y1: prev.y, x2: point.x, y2: point.y });
          editor.pushUndo({ type: "wall_create" });
          editor.clearDrawing();
          editor.addDrawingPoint(point);
        }
      } else if (wallSubMode === "polyline" || wallSubMode === "polygon" || wallSubMode === "bezier") {
        // Multi-click: accumulate points, finish with Enter/Escape or double-click
        editor.addDrawingPoint(point);
      } else if (wallSubMode === "arc") {
        // 3-point: accumulate, auto-create after 3rd click
        if (drawingPoints.length < 2) {
          editor.addDrawingPoint(point);
        } else {
          // Third point: create arc
          activeWalls.create({
            type: "arc",
            points: [
              { x: drawingPoints[0].x, y: drawingPoints[0].y },
              { x: drawingPoints[1].x, y: drawingPoints[1].y },
              { x: point.x, y: point.y },
            ],
          });
          editor.pushUndo({ type: "wall_create" });
          editor.clearDrawing();
        }
      }
    } else if (mode === "room") {
      editor.addDrawingPoint(point);
    } else if (mode === "place_sensor") {
      // Find unplaced nodes or prompt
      const unplaced = nodes.filter((n) => n.canvas_id == null || (n.x == null && n.y == null));
      if (unplaced.length > 0) {
        updateNode(unplaced[0].id, { x: point.x, y: point.y, canvas_id: editor.activeFloorId });
        editor.pushUndo({ type: "node_place", id: unplaced[0].id });
      }
    } else if (mode === "place_door" || mode === "place_window" || mode === "place_stairs" || mode === "place_elevator") {
      const typeMap = { place_door: "door", place_window: "window", place_stairs: "stairs", place_elevator: "elevator" };
      activeBuildingElements.create({
        type: typeMap[mode],
        x: point.x,
        y: point.y,
      });
      editor.pushUndo({ type: "element_create" });
    } else if (mode === "measure") {
      editor.addDrawingPoint(point);
    }
  }, [editor, activeWalls, activeBuildingElements, nodes, updateNode]);

  // Room/wall completion handler (called on double-click or Enter)
  const handleCompleteRoom = useCallback(() => {
    // If in wall mode with multi-point submode, complete the wall
    if (editor.mode === "wall") {
      handleCompleteWall();
      return;
    }
    const { drawingPoints } = editor;
    if (drawingPoints.length < 3) return;
    const name = prompt("Room name:");
    if (!name) { editor.clearDrawing(); return; }
    activeRooms.create({
      name,
      boundary: drawingPoints.map((p) => ({ x: p.x, y: p.y })),
    });
    editor.pushUndo({ type: "room_create" });
    editor.clearDrawing();
  }, [editor, activeRooms, handleCompleteWall]);

  // Delete selection handler
  const handleDeleteSelection = useCallback(() => {
    const { selection } = editor;
    if (!selection) return;
    if (selection.type === "wall") {
      activeWalls.remove(selection.id);
      editor.pushUndo({ type: "wall_delete", id: selection.id });
    } else if (selection.type === "node") {
      // Don't delete node, just unplace it
      updateNode(selection.id, { x: null, y: null, canvas_id: null });
    } else if (selection.type === "room") {
      activeRooms.remove(selection.id);
      editor.pushUndo({ type: "room_delete", id: selection.id });
    } else if (selection.type === "element") {
      activeBuildingElements.remove(selection.id);
      editor.pushUndo({ type: "element_delete", id: selection.id });
    }
    editor.deselect();
  }, [editor, activeWalls, activeRooms, activeBuildingElements, updateNode]);

  // Cursor tracking for drawing previews
  const handleCursorMove = useCallback((point) => {
    editor.setCursorPoint(point);
  }, [editor]);

  // Cancel drawing
  const handleCancelDrawing = useCallback(() => {
    if (editor.drawingPoints.length > 0) {
      editor.clearDrawing();
    } else {
      editor.switchMode("select");
    }
  }, [editor]);

  // Undo/Redo handlers (simplified — just track for UI, actual undo would need snapshots)
  const handleUndo = useCallback(() => {
    editor.popUndo();
  }, [editor]);

  const handleRedo = useCallback(() => {
    editor.popRedo();
  }, [editor]);

  // Floor management handlers
  const handleAddFloor = useCallback(() => {
    const name = prompt("Floor name:", `Floor ${canvases.length + 1}`);
    if (!name) return;
    createCanvas({ name, width: 170, height: 220 });
  }, [canvases.length, createCanvas]);

  const handleDeleteFloor = useCallback((id) => {
    if (!confirm("Delete this floor and all its walls, rooms, and elements?")) return;
    removeCanvas(id);
    if (editor.activeFloorId === id) {
      const remaining = canvases.filter((c) => c.id !== id);
      editor.setActiveFloorId(remaining.length > 0 ? remaining[0].id : null);
    }
  }, [removeCanvas, canvases, editor]);

  const handleCopyFloor = useCallback((id) => {
    copyCanvas(id);
  }, [copyCanvas]);

  const handleUpdateFloor = useCallback((id, body) => {
    updateCanvas(id, body);
  }, [updateCanvas]);

  const handleReorder = useCallback((order) => {
    reorderCanvases(order);
  }, [reorderCanvases]);

  const selectCls = "rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-1 pl-2 pr-6 text-xs text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 100px)" }}>
      {/* Header row */}
      <div className="flex items-center gap-2 px-2 py-1.5 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">3D Editor</h1>
        <select value={sensorKey} onChange={(e) => setSensorKey(e.target.value)} className={selectCls}>
          <option value="">No heatmap</option>
          {SENSOR_TYPES.map((s) => (
            <option key={s.key} value={s.key}>{s.label} ({s.unit})</option>
          ))}
        </select>
        {canvases.length > 1 && (
          <div className="flex items-center gap-1 ml-2">
            <span className="text-[10px] text-gray-500 dark:text-gray-400">Spacing</span>
            <input type="range" min="3.5" max="30" step="0.5" value={floorSpacing}
              onChange={(e) => setFloorSpacing(Number(e.target.value))}
              className="w-20 h-1 accent-blue-600" />
            <span className="text-[10px] text-gray-500 dark:text-gray-400">{floorSpacing}m</span>
          </div>
        )}
      </div>

      {/* Toolbar */}
      <EditorToolbar3D
        mode={editor.mode}
        onSwitchMode={editor.switchMode}
        wallSubMode={editor.wallSubMode}
        onWallSubModeChange={editor.setWallSubMode}
        showGrid={editor.showGrid}
        onToggleGrid={editor.toggleGrid}
        snapToGrid={editor.snapToGrid}
        onToggleSnap={editor.toggleSnap}
        gridSize={editor.gridSize}
        onGridSizeChange={editor.setGridSize}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onCameraPreset={setCameraPreset}
      />

      {/* Main content area */}
      <div className="flex flex-1 min-h-0 border border-gray-200 dark:border-gray-700 rounded-b-lg overflow-hidden">
        {/* Floor Manager */}
        <FloorManagerPanel
          canvases={canvases}
          activeFloorId={editor.activeFloorId}
          onSelectFloor={editor.setActiveFloorId}
          onAddFloor={handleAddFloor}
          onDeleteFloor={handleDeleteFloor}
          onCopyFloor={handleCopyFloor}
          onUpdateFloor={handleUpdateFloor}
          onReorder={handleReorder}
        />

        {/* 3D Viewport */}
        <div className="flex-1 min-w-0">
          {canvases.length > 0 ? (
            <SceneCanvas
              canvases={canvases}
              visibleCanvasIds={visibleCanvasIds}
              allNodes={nodes}
              readings={readings}
              sensorKey={sensorKey}
              heatmapConfig={heatmapConfig}
              floorSpacing={floorSpacing}
              cameraPreset={cameraPreset}
              onPresetApplied={handlePresetApplied}
              editorState={editor}
              wallsHooks={wallsHooks}
              roomsHooks={roomsHooks}
              buildingElementsHooks={buildingElementsHooks}
              nodesHook={nodesHook}
              onFloorClick={handleFloorClick}
              onDoubleClickFloor={handleCompleteRoom}
              onCursorMove={handleCursorMove}
              shadowConfig={shadowConfig}
            />
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500 dark:text-gray-400">
              <div className="text-center">
                <p className="text-sm mb-2">No floors yet.</p>
                <button onClick={handleAddFloor}
                  className="px-3 py-1.5 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700">
                  Add First Floor
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Properties Panel */}
        <PropertiesPanel3D
          selection={editor.selection}
          walls={activeWalls.walls}
          nodes={nodes}
          rooms={activeRooms.rooms}
          buildingElements={activeBuildingElements.elements}
          readings={readings}
          canvases={canvases}
          activeFloorId={editor.activeFloorId}
          sensorKey={sensorKey}
          sensorType={sensorType}
          heatmapConfig={heatmapConfig}
          onHeatmapConfigChange={setHeatmapConfig}
          onUpdateWall={activeWalls.update}
          onUpdateNode={updateNode}
          onUpdateRoom={activeRooms.update}
          onUpdateElement={activeBuildingElements.update}
          onDeleteSelection={handleDeleteSelection}
          shadowConfig={shadowConfig}
          onShadowConfigChange={setShadowConfig}
        />
      </div>

      {/* Keyboard shortcuts system */}
      <SelectionSystem
        mode={editor.mode}
        selection={editor.selection}
        onDeselect={editor.deselect}
        onDeleteSelection={handleDeleteSelection}
        onToggleGrid={editor.toggleGrid}
        onToggleSnap={editor.toggleSnap}
        onCancelDrawing={handleCancelDrawing}
        onCompleteRoom={handleCompleteRoom}
      />

      {/* Room completion listener: double-click completes room polygon */}
      {editor.mode === "room" && editor.drawingPoints.length >= 3 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shadow-lg z-50">
          {editor.drawingPoints.length} points placed. Double-click or press Enter to close room. Escape to cancel.
        </div>
      )}
      {editor.mode === "wall" && editor.drawingPoints.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shadow-lg z-50">
          {editor.wallSubMode === "line" && "Click to place next wall point. Escape to stop."}
          {editor.wallSubMode === "polyline" && `${editor.drawingPoints.length} points. Double-click or Enter to finish polyline. Escape to cancel.`}
          {editor.wallSubMode === "polygon" && `${editor.drawingPoints.length} points. Double-click or Enter to close polygon. Escape to cancel.`}
          {editor.wallSubMode === "arc" && `${editor.drawingPoints.length}/3 arc points. ${editor.drawingPoints.length < 2 ? "Click to place next point." : "Click to set arc endpoint."}`}
          {editor.wallSubMode === "bezier" && `${editor.drawingPoints.length} points. Double-click or Enter to finish curve. Escape to cancel.`}
        </div>
      )}
      {editor.mode === "measure" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shadow-lg z-50">
          {editor.drawingPoints.length === 0 ? "Click to set start point" :
           editor.drawingPoints.length === 1 ? "Click to set end point" :
           `Distance: ${(Math.sqrt(
             Math.pow(editor.drawingPoints[1].x - editor.drawingPoints[0].x, 2) +
             Math.pow(editor.drawingPoints[1].y - editor.drawingPoints[0].y, 2)
           )).toFixed(2)}m — Click again to remeasure`}
        </div>
      )}
    </div>
  );
}
