import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { useTheme } from "../../hooks/useTheme";

const GRID_RES = 2; // meters per cell (lower = more accurate but slower)
const MIN_ROOM_AREA = 25; // minimum m^2 to label as a room

/**
 * Auto-detects enclosed rooms from wall segments using flood-fill,
 * then renders a floating label at each room's centroid.
 *
 * Algorithm:
 * 1. Rasterize walls onto a low-res grid
 * 2. Flood-fill from edges to mark "outside"
 * 3. Find connected components of remaining "inside" cells
 * 4. Label rooms above minimum area threshold
 */
export default function RoomLabels3D({ walls, floorW, floorH }) {
  const { dark } = useTheme();

  const rooms = useMemo(() => {
    if (walls.length === 0) return [];

    const cols = Math.ceil(floorW / GRID_RES);
    const rows = Math.ceil(floorH / GRID_RES);
    // 0 = empty, 1 = wall, 2 = outside, 3+ = room ids
    const grid = new Int16Array(cols * rows);

    // Rasterize walls onto grid using Bresenham-like line drawing
    for (const w of walls) {
      rasterizeLine(
        grid, cols, rows,
        Math.round(w.x1 / GRID_RES), Math.round(w.y1 / GRID_RES),
        Math.round(w.x2 / GRID_RES), Math.round(w.y2 / GRID_RES)
      );
    }

    // Flood fill from all border cells to mark outside
    const queue = [];
    for (let x = 0; x < cols; x++) {
      if (grid[x] === 0) { grid[x] = 2; queue.push(x, 0); }
      const bot = (rows - 1) * cols + x;
      if (grid[bot] === 0) { grid[bot] = 2; queue.push(x, rows - 1); }
    }
    for (let y = 0; y < rows; y++) {
      const left = y * cols;
      if (grid[left] === 0) { grid[left] = 2; queue.push(0, y); }
      const right = y * cols + cols - 1;
      if (grid[right] === 0) { grid[right] = 2; queue.push(cols - 1, y); }
    }

    // BFS flood fill outside
    let qi = 0;
    while (qi < queue.length) {
      const fx = queue[qi++];
      const fy = queue[qi++];
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        const nx = fx + dx;
        const ny = fy + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const ni = ny * cols + nx;
        if (grid[ni] === 0) {
          grid[ni] = 2;
          queue.push(nx, ny);
        }
      }
    }

    // Find connected components of remaining empty cells (rooms)
    const result = [];
    let roomId = 3;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        if (grid[idx] !== 0) continue;

        // BFS to find this room
        let sumX = 0, sumY = 0, count = 0;
        const rq = [x, y];
        grid[idx] = roomId;
        let rqi = 0;
        while (rqi < rq.length) {
          const rx = rq[rqi++];
          const ry = rq[rqi++];
          sumX += rx;
          sumY += ry;
          count++;
          for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nx = rx + dx;
            const ny = ry + dy;
            if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
            const ni = ny * cols + nx;
            if (grid[ni] === 0) {
              grid[ni] = roomId;
              rq.push(nx, ny);
            }
          }
        }

        const area = count * GRID_RES * GRID_RES;
        if (area >= MIN_ROOM_AREA) {
          result.push({
            id: roomId,
            cx: (sumX / count) * GRID_RES,
            cy: (sumY / count) * GRID_RES,
            area,
          });
        }
        roomId++;
      }
    }

    return result;
  }, [walls, floorW, floorH]);

  if (rooms.length === 0) return null;

  return (
    <group>
      {rooms.map((room, i) => (
        <Html
          key={room.id}
          position={[room.cx, 0.1, -room.cy]}
          center
          style={{ pointerEvents: "none" }}
        >
          <div className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
            dark
              ? "bg-gray-700/60 text-gray-300 border border-gray-600/50"
              : "bg-gray-100/60 text-gray-500 border border-gray-300/50"
          }`}>
            Room {i + 1}
            <span className="ml-1 opacity-50">{Math.round(room.area)}m&sup2;</span>
          </div>
        </Html>
      ))}
    </group>
  );
}

/** Rasterize a line segment onto the grid using DDA */
function rasterizeLine(grid, cols, rows, x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  const thickness = 1; // rasterize +-1 cell wide for gap tolerance

  let cx = x0, cy = y0;
  while (true) {
    // Mark cells around the line for thickness
    for (let t = -thickness; t <= thickness; t++) {
      for (let u = -thickness; u <= thickness; u++) {
        const gx = cx + t;
        const gy = cy + u;
        if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
          grid[gy * cols + gx] = 1;
        }
      }
    }

    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; cx += sx; }
    if (e2 < dx) { err += dx; cy += sy; }
  }
}
