import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { useTheme } from "../../hooks/useTheme";
import * as THREE from "three";

const ROOM_SLAB_HEIGHT = 0.08;

export default function Rooms3D({ rooms, selectedRoomId, onSelectRoom, editorMode }) {
  const { dark } = useTheme();

  const roomMeshes = useMemo(() => {
    return rooms.map((room) => {
      const boundary = room.boundary;
      if (!Array.isArray(boundary) || boundary.length < 3) return null;

      // Create shape from boundary points
      // Shape is in local XY plane; after -PI/2 rotation around X,
      // local Y maps to world -Z, so use (x, y) => world (x, _, -y)
      const shape = new THREE.Shape();
      shape.moveTo(boundary[0].x, boundary[0].y);
      for (let i = 1; i < boundary.length; i++) {
        shape.lineTo(boundary[i].x, boundary[i].y);
      }
      shape.closePath();

      // Compute centroid
      let cx = 0, cy = 0;
      for (const p of boundary) { cx += p.x; cy += p.y; }
      cx /= boundary.length;
      cy /= boundary.length;

      return { ...room, shape, cx, cy };
    }).filter(Boolean);
  }, [rooms]);

  return (
    <group>
      {roomMeshes.map((room) => {
        const isSelected = room.id === selectedRoomId;
        const color = room.color || "#3b82f6";

        return (
          <group key={room.id}>
            {/* Room floor overlay */}
            <mesh
              position={[0, ROOM_SLAB_HEIGHT / 2 + 0.01, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={(e) => {
                if (editorMode === "select" || editorMode === "delete") {
                  e.stopPropagation();
                  onSelectRoom?.(room.id);
                }
              }}
              receiveShadow
            >
              <extrudeGeometry args={[room.shape, { depth: ROOM_SLAB_HEIGHT, bevelEnabled: false }]} />
              <meshStandardMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.45 : 0.2}
                side={THREE.DoubleSide}
                emissive={isSelected ? color : "#000000"}
                emissiveIntensity={isSelected ? 0.3 : 0}
              />
            </mesh>

            {/* Room outline */}
            <group position={[0, 0.05, 0]}>
              {room.boundary.map((p, i) => {
                const next = room.boundary[(i + 1) % room.boundary.length];
                const dx = next.x - p.x;
                const dy = next.y - p.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx);
                const mx = (p.x + next.x) / 2;
                const my = (p.y + next.y) / 2;

                return (
                  <mesh key={i} position={[mx, 0, -my]} rotation={[0, -angle, 0]}>
                    <boxGeometry args={[len, 0.05, 0.05]} />
                    <meshStandardMaterial
                      color={isSelected ? "#2563eb" : color}
                      emissive={isSelected ? "#2563eb" : color}
                      emissiveIntensity={0.5}
                    />
                  </mesh>
                );
              })}
            </group>

            {/* Room name label */}
            <Html
              position={[room.cx, 0.3, -room.cy]}
              center
              style={{ pointerEvents: "none" }}
            >
              <div className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${
                dark
                  ? "bg-gray-800/70 text-gray-200 border border-gray-600/50"
                  : "bg-white/70 text-gray-700 border border-gray-300/50"
              }`}>
                {room.name}
                {room.area && <span className="ml-1 opacity-50">{Math.round(room.area)}m&sup2;</span>}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
