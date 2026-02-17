/**
 * Migration: 001-3d-editor
 * Adds floor properties to canvases, rooms table, building_elements table,
 * and room_id to nodes for the 3D building editor.
 *
 * Usage: node migrations/001-3d-editor.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if migration already applied by looking for floor_order column
    const [cols] = await conn.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='canvases' AND COLUMN_NAME='floor_order'",
      [process.env.DB_NAME]
    );
    if (cols.length > 0) {
      console.log("[MIGRATION] 001-3d-editor already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 001-3d-editor...");

    // Add floor columns to canvases
    await conn.query(`
      ALTER TABLE canvases
        ADD COLUMN floor_order INT NOT NULL DEFAULT 0,
        ADD COLUMN floor_height DOUBLE NOT NULL DEFAULT 3.3,
        ADD COLUMN wall_height DOUBLE NOT NULL DEFAULT 3.0,
        ADD COLUMN slab_thickness DOUBLE NOT NULL DEFAULT 0.3
    `);
    console.log("[MIGRATION] Added floor columns to canvases");

    // Set initial floor_order based on existing id order
    const [canvases] = await conn.query("SELECT id FROM canvases ORDER BY id ASC");
    for (let i = 0; i < canvases.length; i++) {
      await conn.query("UPDATE canvases SET floor_order=? WHERE id=?", [i, canvases[i].id]);
    }
    console.log("[MIGRATION] Set initial floor_order for", canvases.length, "canvases");

    // Create rooms table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS rooms (
        id INT AUTO_INCREMENT PRIMARY KEY,
        canvas_id INT NOT NULL,
        name VARCHAR(128) NOT NULL,
        color VARCHAR(32) DEFAULT '#3b82f6',
        boundary JSON NOT NULL,
        area DOUBLE NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (canvas_id) REFERENCES canvases(id) ON DELETE CASCADE
      )
    `);
    console.log("[MIGRATION] Created rooms table");

    // Create building_elements table
    await conn.query(`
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
      )
    `);
    console.log("[MIGRATION] Created building_elements table");

    // Add room_id to nodes
    await conn.query("ALTER TABLE nodes ADD COLUMN room_id INT NULL");
    await conn.query("ALTER TABLE nodes ADD CONSTRAINT fk_nodes_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL");
    console.log("[MIGRATION] Added room_id to nodes");

    console.log("[MIGRATION] 001-3d-editor applied successfully!");
  } catch (err) {
    console.error("[MIGRATION] Error:", err.message);
    throw err;
  } finally {
    conn.release();
  }
}

run()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
