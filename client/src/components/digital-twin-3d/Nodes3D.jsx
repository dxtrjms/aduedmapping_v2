import { useState, useCallback, useMemo } from "react";
import { Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useTheme } from "../../hooks/useTheme";
import { SENSOR_TYPES, valueToColor } from "../../utils/heatmap";
import * as THREE from "three";

const MOUNT_HEIGHT = 2.4;

export default function Nodes3D({
  nodes,
  readings,
  sensorKey,
  selectedNodeId,
  onSelectNode,
  onUpdateNode,
  editorMode,
  yOffset = 0,
}) {
  const { dark } = useTheme();
  const [hoveredId, setHoveredId] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const { raycaster, camera, gl } = useThree();
  // Plane at correct Y offset for this floor
  const floorPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -yOffset), [yOffset]);

  const sensorType = SENSOR_TYPES.find((s) => s.key === sensorKey);

  const readingsMap = {};
  for (const r of readings) readingsMap[r.node_id] = r;

  const bodyColor = dark ? "#4b5563" : "#e5e7eb";
  const bracketColor = dark ? "#374151" : "#9ca3af";
  const selectedRing = "#3b82f6";

  const handleNodeClick = useCallback((e, nodeId) => {
    if (editorMode !== "select" && editorMode !== "delete") return;
    e.stopPropagation();
    onSelectNode?.(nodeId);
  }, [editorMode, onSelectNode]);

  const handleDragStart = useCallback((e, nodeId) => {
    if (editorMode !== "select") return;
    e.stopPropagation();
    setDraggingId(nodeId);

    const onMove = (moveEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((moveEvent.clientX - rect.left) / rect.width) * 2 - 1,
        -((moveEvent.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(mouse, camera);
      const intersect = new THREE.Vector3();
      raycaster.ray.intersectPlane(floorPlane, intersect);
      if (!intersect) return;

      const newX = Math.round(intersect.x * 2) / 2;
      const newY = Math.round(intersect.z * 2) / 2;
      onUpdateNode?.(nodeId, { x: newX, y: newY });
    };

    const onUp = () => {
      setDraggingId(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [editorMode, raycaster, camera, gl, floorPlane, onUpdateNode]);

  return (
    <group>
      {nodes.map((node) => {
        if (node.x == null || node.y == null) return null;

        const reading = readingsMap[node.id];
        const value = reading && sensorKey ? reading[sensorKey] : null;

        let ledColor = "#22c55e";
        if (value != null && !isNaN(value) && sensorType) {
          const t = Math.max(0, Math.min(1, (value - sensorType.min) / (sensorType.max - sensorType.min || 1)));
          const [r, g, b] = valueToColor(t);
          ledColor = `rgb(${r},${g},${b})`;
        }

        const isHovered = hoveredId === node.id;
        const isSelected = node.id === selectedNodeId;
        const scale = isHovered ? 1.15 : 1;

        return (
          <group key={node.id} position={[node.x, MOUNT_HEIGHT, -node.y]}>
            {/* Selection ring */}
            {isSelected && (
              <mesh position={[0, -MOUNT_HEIGHT + 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[1.2, 1.5, 24]} />
                <meshStandardMaterial color={selectedRing} emissive={selectedRing} emissiveIntensity={0.8} transparent opacity={0.7} side={THREE.DoubleSide} />
              </mesh>
            )}

            <group scale={[scale, scale, scale]}>
              {/* Mounting bracket */}
              <mesh position={[0, -0.45, 0]} castShadow>
                <boxGeometry args={[1.4, 0.08, 0.9]} />
                <meshStandardMaterial color={bracketColor} roughness={0.6} metalness={0.3} />
              </mesh>

              {/* Main enclosure body */}
              <mesh
                position={[0, 0, 0]}
                castShadow
                onPointerOver={(e) => { e.stopPropagation(); setHoveredId(node.id); }}
                onPointerOut={() => setHoveredId(null)}
                onClick={(e) => handleNodeClick(e, node.id)}
                onPointerDown={(e) => {
                  if (isSelected && editorMode === "select") handleDragStart(e, node.id);
                }}
              >
                <boxGeometry args={[1.6, 0.7, 1.0]} />
                <meshStandardMaterial
                  color={isSelected ? "#93c5fd" : bodyColor}
                  roughness={0.4}
                  metalness={0.1}
                />
              </mesh>

              {/* Front face accent panel */}
              <mesh position={[0, 0, 0.505]}>
                <planeGeometry args={[1.2, 0.45]} />
                <meshStandardMaterial color={dark ? "#374151" : "#d1d5db"} roughness={0.5} />
              </mesh>

              {/* Vent slits */}
              {[-0.12, 0, 0.12].map((oy, i) => (
                <mesh key={i} position={[0, oy, 0.508]}>
                  <planeGeometry args={[0.9, 0.03]} />
                  <meshStandardMaterial color={dark ? "#1f2937" : "#9ca3af"} />
                </mesh>
              ))}

              {/* Antenna */}
              <mesh position={[0.5, 0.6, 0]} castShadow>
                <cylinderGeometry args={[0.06, 0.06, 0.6, 8]} />
                <meshStandardMaterial color={dark ? "#6b7280" : "#9ca3af"} metalness={0.4} roughness={0.3} />
              </mesh>
              <mesh position={[0.5, 0.95, 0]}>
                <sphereGeometry args={[0.1, 8, 8]} />
                <meshStandardMaterial color={dark ? "#6b7280" : "#9ca3af"} metalness={0.4} />
              </mesh>

              {/* LED indicator */}
              <mesh position={[-0.55, 0.15, 0.505]}>
                <sphereGeometry args={[0.1, 12, 12]} />
                <meshStandardMaterial
                  color={ledColor}
                  emissive={ledColor}
                  emissiveIntensity={0.8}
                />
              </mesh>
            </group>

            {/* Name label */}
            <Html
              distanceFactor={60}
              position={[0, 1.4, 0]}
              center
              style={{ pointerEvents: "none" }}
            >
              <div className={`px-2 py-1 rounded text-xs font-semibold whitespace-nowrap shadow ${
                dark
                  ? "bg-gray-800/90 text-gray-100 border border-gray-600"
                  : "bg-white/90 text-gray-800 border border-gray-300"
              }`}>
                {node.name || `Node ${node.id}`}
                {value != null && sensorType && (
                  <span className="ml-1.5 font-normal opacity-75">
                    {Number(value).toFixed(1)}{sensorType.unit}
                  </span>
                )}
              </div>
            </Html>

            {/* Hover tooltip */}
            {isHovered && reading && (
              <Html
                distanceFactor={50}
                position={[0, 3.5, 0]}
                center
                style={{ pointerEvents: "none", zIndex: 50 }}
              >
                <div className={`px-3 py-2.5 rounded-lg text-xs shadow-xl min-w-[160px] ${
                  dark
                    ? "bg-gray-900/95 text-gray-100 border border-gray-500"
                    : "bg-white/95 text-gray-900 border border-gray-300"
                }`}>
                  <div className="font-bold mb-1.5 text-sm">{node.name || `Node ${node.id}`}</div>
                  {SENSOR_TYPES.map((st) => {
                    const v = reading[st.key];
                    if (v == null) return null;
                    return (
                      <div key={st.key} className="flex justify-between gap-4 py-0.5">
                        <span className="opacity-60">{st.label}</span>
                        <span className="font-medium">{Number(v).toFixed(1)} {st.unit}</span>
                      </div>
                    );
                  })}
                  {reading.battery != null && (
                    <div className="flex justify-between gap-4 py-0.5 mt-1 border-t border-gray-300 dark:border-gray-600 pt-1">
                      <span className="opacity-60">Battery</span>
                      <span className="font-medium">{reading.battery}%</span>
                    </div>
                  )}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
