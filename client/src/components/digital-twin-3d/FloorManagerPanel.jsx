import { useState } from "react";
import {
  PlusIcon,
  TrashIcon,
  DocumentDuplicateIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";

export default function FloorManagerPanel({
  canvases,
  activeFloorId,
  onSelectFloor,
  onAddFloor,
  onDeleteFloor,
  onCopyFloor,
  onUpdateFloor,
  onReorder,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editHeight, setEditHeight] = useState("");
  const [editWallHeight, setEditWallHeight] = useState("");

  const startEdit = (c) => {
    setEditingId(c.id);
    setEditName(c.name);
    setEditHeight(String(c.floor_height ?? 3.3));
    setEditWallHeight(String(c.wall_height ?? 3.0));
  };

  const saveEdit = () => {
    if (!editingId) return;
    onUpdateFloor(editingId, {
      name: editName,
      floor_height: parseFloat(editHeight) || 3.3,
      wall_height: parseFloat(editWallHeight) || 3.0,
    });
    setEditingId(null);
  };

  const moveFloor = (index, direction) => {
    const newOrder = canvases.map((c) => c.id);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= newOrder.length) return;
    [newOrder[index], newOrder[targetIndex]] = [newOrder[targetIndex], newOrder[index]];
    onReorder(newOrder);
  };

  const btnSm = "p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors";

  return (
    <div className="w-48 shrink-0 flex flex-col border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Floors</h3>
        <button
          onClick={onAddFloor}
          className="p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-900/30 text-blue-600 dark:text-blue-400"
          title="Add floor"
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {canvases.map((c, i) => (
          <div key={c.id}>
            {editingId === c.id ? (
              <div className="px-2 py-1.5 space-y-1 bg-blue-50/50 dark:bg-blue-900/20 border-y border-blue-200 dark:border-blue-800">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-1.5 py-0.5 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  placeholder="Floor name"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); if (e.key === "Escape") setEditingId(null); }}
                />
                <div className="flex gap-1">
                  <div className="flex-1">
                    <label className="text-[9px] text-gray-500">Height</label>
                    <input type="number" step="0.1" value={editHeight} onChange={(e) => setEditHeight(e.target.value)}
                      className="w-full px-1 py-0.5 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                  </div>
                  <div className="flex-1">
                    <label className="text-[9px] text-gray-500">Wall H</label>
                    <input type="number" step="0.1" value={editWallHeight} onChange={(e) => setEditWallHeight(e.target.value)}
                      className="w-full px-1 py-0.5 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                  </div>
                </div>
                <div className="flex gap-1 justify-end">
                  <button onClick={() => setEditingId(null)} className="px-2 py-0.5 text-[10px] rounded bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300">Cancel</button>
                  <button onClick={saveEdit} className="px-2 py-0.5 text-[10px] rounded bg-blue-600 text-white">Save</button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => onSelectFloor(c.id)}
                className={`flex items-center gap-1 px-2 py-1.5 cursor-pointer transition-colors ${
                  activeFloorId === c.id
                    ? "bg-blue-50 dark:bg-blue-900/30 border-l-2 border-blue-500"
                    : "hover:bg-gray-50 dark:hover:bg-gray-700/50 border-l-2 border-transparent"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                    {c.name || `Floor ${i + 1}`}
                  </div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400">
                    {c.width}x{c.height}m
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100"
                  style={{ opacity: activeFloorId === c.id ? 1 : undefined }}
                >
                  {activeFloorId === c.id && (
                    <>
                      <button onClick={(e) => { e.stopPropagation(); moveFloor(i, -1); }} className={btnSm} title="Move up">
                        <ChevronUpIcon className="h-3 w-3" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); moveFloor(i, 1); }} className={btnSm} title="Move down">
                        <ChevronDownIcon className="h-3 w-3" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); startEdit(c); }} className={btnSm} title="Edit">
                        <PencilSquareIcon className="h-3 w-3" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); onCopyFloor(c.id); }} className={btnSm} title="Copy floor">
                        <DocumentDuplicateIcon className="h-3 w-3" />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); onDeleteFloor(c.id); }}
                        className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/30 text-red-500 transition-colors" title="Delete">
                        <TrashIcon className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
