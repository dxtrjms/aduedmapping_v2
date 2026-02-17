import { useState, useCallback, useRef } from "react";

const MODES = [
  "select", "wall", "room", "place_sensor",
  "place_door", "place_window", "place_stairs", "place_elevator",
  "measure", "delete",
];

export function useEditorState() {
  const [mode, setMode] = useState("select");
  const [activeFloorId, setActiveFloorId] = useState(null);
  const [selection, setSelection] = useState(null); // { type: 'wall'|'node'|'room'|'element', id }
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [gridSize, setGridSize] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [wallSubMode, setWallSubMode] = useState("line"); // 'line'|'polygon'|'polyline'|'arc'|'bezier'
  const [drawingPoints, setDrawingPoints] = useState([]);
  const [cursorPoint, setCursorPoint] = useState(null);
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const [undoCount, setUndoCount] = useState(0); // trigger re-renders

  const snap = useCallback((coord) => {
    if (!snapToGrid) return coord;
    return Math.round(coord / gridSize) * gridSize;
  }, [snapToGrid, gridSize]);

  const switchMode = useCallback((newMode) => {
    if (MODES.includes(newMode)) {
      setMode(newMode);
      setDrawingPoints([]);
      if (newMode !== "select") setSelection(null);
    }
  }, []);

  const select = useCallback((type, id) => {
    setSelection(type && id != null ? { type, id } : null);
  }, []);

  const deselect = useCallback(() => {
    setSelection(null);
  }, []);

  const addDrawingPoint = useCallback((point) => {
    setDrawingPoints((prev) => [...prev, point]);
  }, []);

  const clearDrawing = useCallback(() => {
    setDrawingPoints([]);
  }, []);

  const pushUndo = useCallback((action) => {
    undoStackRef.current.push(action);
    redoStackRef.current = [];
    setUndoCount((c) => c + 1);
  }, []);

  const popUndo = useCallback(() => {
    const action = undoStackRef.current.pop();
    if (action) {
      redoStackRef.current.push(action);
      setUndoCount((c) => c + 1);
    }
    return action || null;
  }, []);

  const popRedo = useCallback(() => {
    const action = redoStackRef.current.pop();
    if (action) {
      undoStackRef.current.push(action);
      setUndoCount((c) => c + 1);
    }
    return action || null;
  }, []);

  const toggleGrid = useCallback(() => setShowGrid((v) => !v), []);
  const toggleSnap = useCallback(() => setSnapToGrid((v) => !v), []);

  return {
    mode,
    activeFloorId,
    selection,
    snapToGrid,
    gridSize,
    showGrid,
    wallSubMode,
    drawingPoints,
    cursorPoint,
    canUndo: undoStackRef.current.length > 0,
    canRedo: redoStackRef.current.length > 0,
    snap,
    switchMode,
    setActiveFloorId,
    select,
    deselect,
    addDrawingPoint,
    clearDrawing,
    setGridSize,
    setWallSubMode,
    toggleGrid,
    toggleSnap,
    setCursorPoint,
    pushUndo,
    popUndo,
    popRedo,
  };
}
