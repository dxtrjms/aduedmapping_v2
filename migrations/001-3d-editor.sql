-- 001-3d-editor.sql
-- Adds floor properties, rooms, building elements for 3D editor

-- Extend canvases table with floor properties
ALTER TABLE canvases
  ADD COLUMN floor_order INT NOT NULL DEFAULT 0,
  ADD COLUMN floor_height DOUBLE NOT NULL DEFAULT 3.3,
  ADD COLUMN wall_height DOUBLE NOT NULL DEFAULT 3.0,
  ADD COLUMN slab_thickness DOUBLE NOT NULL DEFAULT 0.3;

-- Rooms table: user-defined room boundaries
CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  canvas_id INT NOT NULL,
  name VARCHAR(128) NOT NULL,
  color VARCHAR(32) DEFAULT '#3b82f6',
  boundary JSON NOT NULL,
  area DOUBLE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE
);

-- Building elements: doors, windows, stairs, elevators
CREATE TABLE IF NOT EXISTS building_elements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  canvas_id INT NOT NULL,
  type ENUM('door','window','stairs','elevator') NOT NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  width DOUBLE NOT NULL DEFAULT 1.0,
  height DOUBLE NOT NULL DEFAULT 2.1,
  rotation DOUBLE NOT NULL DEFAULT 0,
  wall_id INT NULL,
  properties JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE,
  FOREIGN KEY (wall_id) REFERENCES walls(id) ON DELETE SET NULL
);

-- Add room_id to nodes for room association
ALTER TABLE nodes ADD COLUMN room_id INT NULL;
ALTER TABLE nodes ADD CONSTRAINT fk_nodes_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL;
