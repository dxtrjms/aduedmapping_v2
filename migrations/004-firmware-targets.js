/**
 * Migration: 004-firmware-targets
 * Adds firmware_node_targets table for per-node firmware targeting.
 *
 * Usage: node migrations/004-firmware-targets.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if migration already applied
    const [tables] = await conn.query(
      "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='firmware_node_targets'",
      [process.env.DB_NAME]
    );
    if (tables.length > 0) {
      console.log("[MIGRATION] 004-firmware-targets already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 004-firmware-targets...");

    await conn.query(`
      CREATE TABLE IF NOT EXISTS firmware_node_targets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        firmware_id INT NOT NULL,
        device_id VARCHAR(64) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_device_target (device_id),
        CONSTRAINT fk_fnt_firmware FOREIGN KEY (firmware_id) REFERENCES firmware_versions(id) ON DELETE CASCADE
      )
    `);
    console.log("[MIGRATION] Created firmware_node_targets table");

    console.log("[MIGRATION] 004-firmware-targets applied successfully!");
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
