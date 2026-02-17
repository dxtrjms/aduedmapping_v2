import {
  CursorArrowRaysIcon,
  PencilIcon,
  Square3Stack3DIcon,
  CpuChipIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  TrashIcon,
  ViewfinderCircleIcon,
  ArrowRightEndOnRectangleIcon,
  WindowIcon,
  ArrowsUpDownIcon,
  ArrowUpOnSquareIcon,
} from "@heroicons/react/24/outline";

const CAMERA_PRESETS = [
  { id: "perspective", label: "Perspective" },
  { id: "top", label: "Top" },
  { id: "front", label: "Front" },
  { id: "isometric", label: "Iso" },
];

const TOOLS = [
  { mode: "select", label: "Select", icon: CursorArrowRaysIcon },
  { mode: "wall", label: "Wall", icon: PencilIcon },
  { mode: "room", label: "Room", icon: Square3Stack3DIcon },
  { mode: "place_door", label: "Door", icon: ArrowRightEndOnRectangleIcon },
  { mode: "place_window", label: "Window", icon: WindowIcon },
  { mode: "place_stairs", label: "Stairs", icon: ArrowsUpDownIcon },
  { mode: "place_elevator", label: "Elevator", icon: ArrowUpOnSquareIcon },
  { mode: "place_sensor", label: "Sensor", icon: CpuChipIcon },
  { mode: "measure", label: "Measure", icon: ViewfinderCircleIcon },
  { mode: "delete", label: "Delete", icon: TrashIcon },
];

const WALL_SUB_MODES = [
  { id: "line", label: "Line" },
  { id: "polyline", label: "Polyline" },
  { id: "polygon", label: "Polygon" },
  { id: "arc", label: "Arc" },
  { id: "bezier", label: "Bezier" },
];

export default function EditorToolbar3D({
  mode,
  onSwitchMode,
  wallSubMode,
  onWallSubModeChange,
  showGrid,
  onToggleGrid,
  snapToGrid,
  onToggleSnap,
  gridSize,
  onGridSizeChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onCameraPreset,
}) {
  const btnBase = "px-2 py-1.5 rounded text-xs font-medium border transition-colors";
  const btnActive = "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-500";
  const btnDefault = "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700";

  return (
    <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 rounded-t-lg">
      {/* Tool buttons */}
      <div className="flex items-center gap-0.5 border-r border-gray-200 dark:border-gray-700 pr-2 mr-1">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.mode}
              onClick={() => onSwitchMode(tool.mode)}
              className={`${btnBase} ${mode === tool.mode ? btnActive : btnDefault}`}
              title={tool.label}
            >
              <span className="flex items-center gap-1">
                <Icon className="h-4 w-4" />
                <span className="hidden xl:inline">{tool.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Wall sub-mode */}
      {mode === "wall" && (
        <div className="flex items-center gap-0.5 border-r border-gray-200 dark:border-gray-700 pr-2 mr-1">
          {WALL_SUB_MODES.map((sub) => (
            <button
              key={sub.id}
              onClick={() => onWallSubModeChange?.(sub.id)}
              className={`${btnBase} ${wallSubMode === sub.id ? btnActive : btnDefault}`}
              title={sub.label}
            >
              {sub.label}
            </button>
          ))}
        </div>
      )}

      {/* Grid & Snap */}
      <div className="flex items-center gap-1 border-r border-gray-200 dark:border-gray-700 pr-2 mr-1">
        <button
          onClick={onToggleGrid}
          className={`${btnBase} ${showGrid ? btnActive : btnDefault}`}
          title="Toggle Grid (G)"
        >
          Grid
        </button>
        <button
          onClick={onToggleSnap}
          className={`${btnBase} ${snapToGrid ? btnActive : btnDefault}`}
          title="Toggle Snap (S)"
        >
          Snap
        </button>
        <select
          value={gridSize}
          onChange={(e) => onGridSizeChange(Number(e.target.value))}
          className="rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-1 pl-1.5 pr-5 text-xs text-gray-700 dark:text-gray-300"
          title="Grid size"
        >
          <option value={0.5}>0.5m</option>
          <option value={1}>1m</option>
          <option value={2}>2m</option>
          <option value={5}>5m</option>
        </select>
      </div>

      {/* Undo/Redo */}
      <div className="flex items-center gap-0.5 border-r border-gray-200 dark:border-gray-700 pr-2 mr-1">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={`${btnBase} ${btnDefault} ${!canUndo ? "opacity-40 cursor-not-allowed" : ""}`}
          title="Undo"
        >
          <ArrowUturnLeftIcon className="h-4 w-4" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={`${btnBase} ${btnDefault} ${!canRedo ? "opacity-40 cursor-not-allowed" : ""}`}
          title="Redo"
        >
          <ArrowUturnRightIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Camera presets */}
      <div className="flex items-center gap-0.5 ml-auto">
        {CAMERA_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => onCameraPreset(p.id)}
            className={`${btnBase} ${btnDefault}`}
            title={p.label}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
