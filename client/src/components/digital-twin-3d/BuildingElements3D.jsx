import { useTheme } from "../../hooks/useTheme";
import * as THREE from "three";

function Door3D({ element, isSelected, dark }) {
  const w = element.width || 1.0;
  const h = element.height || 2.1;
  const frameColor = dark ? "#78716c" : "#a8a29e";
  const panelColor = isSelected ? "#3b82f6" : (dark ? "#57534e" : "#d6d3d1");

  return (
    <group position={[element.x, 0, -element.y]} rotation={[0, -(element.rotation || 0), 0]}>
      {/* Door frame */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.12, h + 0.06, 0.15]} />
        <meshStandardMaterial color={frameColor} roughness={0.7} />
      </mesh>
      {/* Door panel */}
      <mesh position={[0, h / 2, 0.02]}>
        <boxGeometry args={[w - 0.06, h - 0.06, 0.06]} />
        <meshStandardMaterial
          color={panelColor}
          roughness={0.5}
          emissive={isSelected ? "#3b82f6" : "#000000"}
          emissiveIntensity={isSelected ? 0.2 : 0}
        />
      </mesh>
      {/* Door handle */}
      <mesh position={[w * 0.35, h * 0.45, 0.08]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshStandardMaterial color="#d4d4d8" metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Window3D({ element, isSelected, dark }) {
  const w = element.width || 1.2;
  const h = element.height || 1.2;
  const sillHeight = element.properties?.sill_height ?? 1.0;
  const frameColor = dark ? "#a1a1aa" : "#e4e4e7";
  const glassColor = isSelected ? "#60a5fa" : "#93c5fd";

  return (
    <group position={[element.x, sillHeight, -element.y]} rotation={[0, -(element.rotation || 0), 0]}>
      {/* Window frame */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.1, h + 0.1, 0.12]} />
        <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.1} />
      </mesh>
      {/* Glass pane */}
      <mesh position={[0, h / 2, 0.01]}>
        <boxGeometry args={[w - 0.08, h - 0.08, 0.03]} />
        <meshStandardMaterial
          color={glassColor}
          transparent
          opacity={0.35}
          roughness={0.05}
          metalness={0.1}
          emissive={isSelected ? "#3b82f6" : "#000000"}
          emissiveIntensity={isSelected ? 0.3 : 0}
        />
      </mesh>
      {/* Crossbar */}
      <mesh position={[0, h / 2, 0.04]}>
        <boxGeometry args={[w - 0.08, 0.04, 0.04]} />
        <meshStandardMaterial color={frameColor} />
      </mesh>
      <mesh position={[0, h / 2, 0.04]}>
        <boxGeometry args={[0.04, h - 0.08, 0.04]} />
        <meshStandardMaterial color={frameColor} />
      </mesh>
    </group>
  );
}

function Stairs3D({ element, isSelected, dark }) {
  const w = element.width || 2.0;
  const h = element.height || 3.3;
  const steps = 12;
  const stepH = h / steps;
  const stepD = 0.28;
  const stepColor = isSelected ? "#3b82f6" : (dark ? "#6b7280" : "#d1d5db");

  return (
    <group position={[element.x, 0, -element.y]} rotation={[0, -(element.rotation || 0), 0]}>
      {Array.from({ length: steps }, (_, i) => (
        <mesh key={i} position={[0, stepH * (i + 0.5), -stepD * i]} castShadow>
          <boxGeometry args={[w, stepH, stepD]} />
          <meshStandardMaterial
            color={stepColor}
            roughness={0.7}
            emissive={isSelected ? "#3b82f6" : "#000000"}
            emissiveIntensity={isSelected ? 0.15 : 0}
          />
        </mesh>
      ))}
      {/* Side rails */}
      {[-w / 2, w / 2].map((xOff, ri) => (
        <mesh key={ri} position={[xOff, h / 2 + 0.4, -stepD * steps / 2]}>
          <boxGeometry args={[0.05, h + 0.8, stepD * steps + 0.1]} />
          <meshStandardMaterial color={dark ? "#9ca3af" : "#a1a1aa"} metalness={0.3} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Elevator3D({ element, isSelected, dark }) {
  const w = element.width || 2.0;
  const h = element.height || 3.3;
  const d = 2.0;
  const shaftColor = isSelected ? "#3b82f6" : (dark ? "#4b5563" : "#9ca3af");

  return (
    <group position={[element.x, 0, -element.y]} rotation={[0, -(element.rotation || 0), 0]}>
      {/* Shaft walls (4 sides, open front) */}
      {/* Back */}
      <mesh position={[0, h / 2, -d / 2]}>
        <boxGeometry args={[w, h, 0.1]} />
        <meshStandardMaterial color={shaftColor} roughness={0.6}
          emissive={isSelected ? "#3b82f6" : "#000000"} emissiveIntensity={isSelected ? 0.15 : 0} />
      </mesh>
      {/* Left */}
      <mesh position={[-w / 2, h / 2, 0]}>
        <boxGeometry args={[0.1, h, d]} />
        <meshStandardMaterial color={shaftColor} roughness={0.6} />
      </mesh>
      {/* Right */}
      <mesh position={[w / 2, h / 2, 0]}>
        <boxGeometry args={[0.1, h, d]} />
        <meshStandardMaterial color={shaftColor} roughness={0.6} />
      </mesh>
      {/* Floor */}
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[w - 0.2, 0.1, d - 0.2]} />
        <meshStandardMaterial color={dark ? "#374151" : "#e5e7eb"} />
      </mesh>
      {/* Door tracks */}
      <mesh position={[0, h / 2, d / 2]}>
        <boxGeometry args={[w + 0.1, h, 0.04]} />
        <meshStandardMaterial color={dark ? "#6b7280" : "#d1d5db"} metalness={0.3} />
      </mesh>
    </group>
  );
}

export default function BuildingElements3D({ elements, selectedElementId, onSelectElement, editorMode }) {
  const { dark } = useTheme();

  const handleClick = (e, elId) => {
    if (editorMode !== "select" && editorMode !== "delete") return;
    e.stopPropagation();
    onSelectElement?.(elId);
  };

  return (
    <group>
      {elements.map((el) => {
        const isSelected = el.id === selectedElementId;
        const Component = {
          door: Door3D,
          window: Window3D,
          stairs: Stairs3D,
          elevator: Elevator3D,
        }[el.type];

        if (!Component) return null;

        return (
          <group key={el.id} onClick={(e) => handleClick(e, el.id)}>
            <Component element={el} isSelected={isSelected} dark={dark} />
          </group>
        );
      })}
    </group>
  );
}
