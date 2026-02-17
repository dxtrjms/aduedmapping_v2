import { useEffect } from "react";

export default function SelectionSystem({
  mode,
  selection,
  onDeselect,
  onDeleteSelection,
  onToggleGrid,
  onToggleSnap,
  onCancelDrawing,
  onCompleteRoom,
}) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't intercept when typing in inputs
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;

      switch (e.key) {
        case "Delete":
        case "Backspace":
          if (selection) {
            e.preventDefault();
            onDeleteSelection();
          }
          break;
        case "Escape":
          e.preventDefault();
          if (mode === "wall" || mode === "room" || mode === "measure") {
            onCancelDrawing();
          } else {
            onDeselect();
          }
          break;
        case "Enter":
          if ((mode === "room" || mode === "wall") && onCompleteRoom) {
            e.preventDefault();
            onCompleteRoom();
          }
          break;
        case "g":
        case "G":
          e.preventDefault();
          onToggleGrid();
          break;
        case "s":
        case "S":
          e.preventDefault();
          onToggleSnap();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, selection, onDeselect, onDeleteSelection, onToggleGrid, onToggleSnap, onCancelDrawing, onCompleteRoom]);

  return null;
}
