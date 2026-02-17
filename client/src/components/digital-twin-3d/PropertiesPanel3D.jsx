import { useState, useEffect } from "react";
import { SENSOR_TYPES } from "../../utils/heatmap";
import HeatmapSettings from "../digital-twin/HeatmapSettings";

export default function PropertiesPanel3D({
  selection,
  walls,
  nodes,
  rooms,
  buildingElements,
  readings,
  canvases,
  activeFloorId,
  sensorKey,
  sensorType,
  heatmapConfig,
  onHeatmapConfigChange,
  onUpdateWall,
  onUpdateNode,
  onUpdateRoom,
  onUpdateElement,
  onDeleteSelection,
  shadowConfig,
  onShadowConfigChange,
}) {
  const [editValues, setEditValues] = useState({});

  // Reset edit values when selection changes
  useEffect(() => {
    setEditValues({});
  }, [selection?.type, selection?.id]);

  const activeCanvas = canvases.find((c) => c.id === activeFloorId);
  const visibleNodeCount = nodes.filter((n) => n.canvas_id === activeFloorId).length;

  const cardCls = "rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3";
  const labelCls = "text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wider";
  const inputCls = "w-full px-2 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100";

  // Selected wall details
  if (selection?.type === "wall") {
    const wall = walls.find((w) => w.id === selection.id);
    if (!wall) return null;
    const wtype = wall.type || "line";
    const isLine = wtype === "line" || !wall.points;

    let lengthLabel = "";
    if (isLine) {
      const dx = wall.x2 - wall.x1;
      const dy = wall.y2 - wall.y1;
      lengthLabel = Math.sqrt(dx * dx + dy * dy).toFixed(1) + "m";
    }

    return (
      <div className="w-56 shrink-0 space-y-3 overflow-y-auto p-2">
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Wall</h3>
          <div className="space-y-1.5">
            <div><span className={labelCls}>Type</span><div className="text-xs text-gray-900 dark:text-gray-100 capitalize">{wtype}</div></div>
            {isLine ? (
              <>
                <div><span className={labelCls}>Length</span><div className="text-xs text-gray-900 dark:text-gray-100">{lengthLabel}</div></div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div><span className={labelCls}>X1</span><div className="text-xs">{wall.x1?.toFixed(1)}</div></div>
                  <div><span className={labelCls}>Y1</span><div className="text-xs">{wall.y1?.toFixed(1)}</div></div>
                  <div><span className={labelCls}>X2</span><div className="text-xs">{wall.x2?.toFixed(1)}</div></div>
                  <div><span className={labelCls}>Y2</span><div className="text-xs">{wall.y2?.toFixed(1)}</div></div>
                </div>
              </>
            ) : (
              <div><span className={labelCls}>Points</span><div className="text-xs text-gray-900 dark:text-gray-100">{wall.points?.length || 0} vertices</div></div>
            )}
          </div>
          <button onClick={() => onDeleteSelection()} className="mt-2 w-full px-2 py-1 text-xs rounded bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50">
            Delete Wall
          </button>
        </div>
      </div>
    );
  }

  // Selected node details
  if (selection?.type === "node") {
    const node = nodes.find((n) => n.id === selection.id);
    if (!node) return null;
    const readingsMap = {};
    for (const r of readings) readingsMap[r.node_id] = r;
    const reading = readingsMap[node.id];
    return (
      <div className="w-56 shrink-0 space-y-3 overflow-y-auto p-2">
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Sensor Node</h3>
          <div className="space-y-1.5">
            <div><span className={labelCls}>Name</span><div className="text-xs text-gray-900 dark:text-gray-100">{node.name}</div></div>
            <div><span className={labelCls}>Device ID</span><div className="text-xs text-gray-500">{node.device_id}</div></div>
            <div className="grid grid-cols-2 gap-1.5">
              <div><span className={labelCls}>X</span><div className="text-xs">{node.x?.toFixed(1) ?? "-"}</div></div>
              <div><span className={labelCls}>Y</span><div className="text-xs">{node.y?.toFixed(1) ?? "-"}</div></div>
            </div>
            {reading && (
              <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                <span className={labelCls}>Latest Readings</span>
                <div className="space-y-0.5 mt-1">
                  {SENSOR_TYPES.map((st) => {
                    const v = reading[st.key];
                    if (v == null) return null;
                    return (
                      <div key={st.key} className="flex justify-between text-xs">
                        <span className="text-gray-500 dark:text-gray-400">{st.label}</span>
                        <span className="text-gray-900 dark:text-gray-100">{Number(v).toFixed(1)} {st.unit}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Selected room details
  if (selection?.type === "room") {
    const room = rooms.find((r) => r.id === selection.id);
    if (!room) return null;
    return (
      <div className="w-56 shrink-0 space-y-3 overflow-y-auto p-2">
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Room</h3>
          <div className="space-y-1.5">
            <div>
              <span className={labelCls}>Name</span>
              <input className={inputCls} value={editValues.name ?? room.name}
                onChange={(e) => setEditValues((v) => ({ ...v, name: e.target.value }))}
                onBlur={() => { if (editValues.name !== undefined) onUpdateRoom(room.id, { name: editValues.name }); }}
                onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
              />
            </div>
            <div>
              <span className={labelCls}>Color</span>
              <input type="color" value={editValues.color ?? room.color ?? "#3b82f6"}
                onChange={(e) => { setEditValues((v) => ({ ...v, color: e.target.value })); onUpdateRoom(room.id, { color: e.target.value }); }}
                className="w-full h-6 rounded border border-gray-300 dark:border-gray-600 cursor-pointer"
              />
            </div>
            <div><span className={labelCls}>Area</span><div className="text-xs text-gray-900 dark:text-gray-100">{room.area?.toFixed(1) ?? "-"} m&sup2;</div></div>
            <div><span className={labelCls}>Vertices</span><div className="text-xs text-gray-500">{room.boundary?.length ?? 0}</div></div>
          </div>
          <button onClick={() => onDeleteSelection()} className="mt-2 w-full px-2 py-1 text-xs rounded bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50">
            Delete Room
          </button>
        </div>
      </div>
    );
  }

  // Selected building element details
  if (selection?.type === "element") {
    const el = buildingElements.find((e) => e.id === selection.id);
    if (!el) return null;
    return (
      <div className="w-56 shrink-0 space-y-3 overflow-y-auto p-2">
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2 capitalize">{el.type}</h3>
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <div><span className={labelCls}>X</span><div className="text-xs">{el.x?.toFixed(1)}</div></div>
              <div><span className={labelCls}>Y</span><div className="text-xs">{el.y?.toFixed(1)}</div></div>
              <div><span className={labelCls}>Width</span><div className="text-xs">{el.width}m</div></div>
              <div><span className={labelCls}>Height</span><div className="text-xs">{el.height}m</div></div>
            </div>
          </div>
          <button onClick={() => onDeleteSelection()} className="mt-2 w-full px-2 py-1 text-xs rounded bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50">
            Delete {el.type}
          </button>
        </div>
      </div>
    );
  }

  // Default: building summary + heatmap settings
  return (
    <div className="w-56 shrink-0 space-y-3 overflow-y-auto p-2">
      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Building</h3>
        <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
          <div className="flex justify-between"><span>Total floors</span><span>{canvases.length}</span></div>
          <div className="flex justify-between"><span>Active floor</span><span>{activeCanvas?.name || "-"}</span></div>
          <div className="flex justify-between"><span>Sensor nodes</span><span>{visibleNodeCount}</span></div>
        </div>
      </div>

      <HeatmapSettings config={heatmapConfig} onChange={onHeatmapConfigChange} sensorType={sensorType} />

      {/* 3D Heatmap Pillars */}
      {sensorKey && sensorType && (
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">3D Heatmap</h3>
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={heatmapConfig.pillars3d === true}
                onChange={(e) => onHeatmapConfigChange((prev) => ({ ...prev, pillars3d: e.target.checked }))}
                className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-gray-700 dark:text-gray-300 font-medium">Show 3D Pillars</span>
            </label>
            {heatmapConfig.pillars3d && (
              <div>
                <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Pillar Opacity ({Math.round((heatmapConfig.pillarOpacity ?? 180) / 255 * 100)}%)
                </label>
                <input
                  type="range" min="30" max="255" step="5"
                  value={heatmapConfig.pillarOpacity ?? 180}
                  onChange={(e) => onHeatmapConfigChange((prev) => ({ ...prev, pillarOpacity: Number(e.target.value) }))}
                  className="w-full h-1.5 bg-gray-200 dark:bg-gray-600 rounded-lg cursor-pointer accent-blue-600"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {sensorKey && sensorType && (
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Color Legend</h3>
          <div className="h-3 rounded-full" style={{
            background: "linear-gradient(to right, #0000ff, #00ffff, #00ff00, #ffff00, #ff0000)",
          }} />
          <div className="flex justify-between mt-1 text-xs text-gray-600 dark:text-gray-400">
            <span>{sensorType.min}{sensorType.unit}</span>
            <span>{sensorType.max}{sensorType.unit}</span>
          </div>
        </div>
      )}

      {/* Shadow & Lighting Controls */}
      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Shadows & Lighting</h3>
        <div className="space-y-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={shadowConfig?.enabled !== false}
              onChange={(e) => onShadowConfigChange?.((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-gray-700 dark:text-gray-300 font-medium">Enable Shadows</span>
          </label>
          <div>
            <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">
              Shadow Intensity ({Math.round((shadowConfig?.intensity ?? 1.0) * 100)}%)
            </label>
            <input
              type="range" min="0" max="2" step="0.1"
              value={shadowConfig?.intensity ?? 1.0}
              onChange={(e) => onShadowConfigChange?.((prev) => ({ ...prev, intensity: Number(e.target.value) }))}
              className="w-full h-1.5 bg-gray-200 dark:bg-gray-600 rounded-lg cursor-pointer accent-blue-600"
            />
          </div>
          <div>
            <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">
              Ambient Light ({Math.round((shadowConfig?.ambientLevel ?? 0.6) * 100)}%)
            </label>
            <input
              type="range" min="0.1" max="1.5" step="0.05"
              value={shadowConfig?.ambientLevel ?? 0.6}
              onChange={(e) => onShadowConfigChange?.((prev) => ({ ...prev, ambientLevel: Number(e.target.value) }))}
              className="w-full h-1.5 bg-gray-200 dark:bg-gray-600 rounded-lg cursor-pointer accent-blue-600"
            />
          </div>
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Controls</h3>
        <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
          <div>Left drag — Orbit</div>
          <div>Right drag — Pan</div>
          <div>Scroll — Zoom</div>
          <div>Delete — Remove selected</div>
          <div>Escape — Cancel / Deselect</div>
          <div>G — Toggle grid</div>
          <div>S — Toggle snap</div>
        </div>
      </div>
    </div>
  );
}
