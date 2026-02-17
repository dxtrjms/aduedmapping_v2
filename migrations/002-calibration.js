/**
 * Migration: 002-calibration
 * Adds calibration_sessions and calibrations tables,
 * plus calibration_id FK on nodes table.
 *
 * Usage: node migrations/002-calibration.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if migration already applied
    const [tables] = await conn.query(
      "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='calibration_sessions'",
      [process.env.DB_NAME]
    );
    if (tables.length > 0) {
      console.log("[MIGRATION] 002-calibration already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 002-calibration...");

    // Create calibration_sessions table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS calibration_sessions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        session_id VARCHAR(64) NOT NULL UNIQUE,
        status ENUM('active','completed','cancelled') NOT NULL DEFAULT 'active',
        duration_minutes INT NOT NULL DEFAULT 5,
        started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        stopped_at TIMESTAMP NULL
      )
    `);
    console.log("[MIGRATION] Created calibration_sessions table");

    // Create calibrations table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS calibrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        node_id INT NOT NULL,
        session_id VARCHAR(64) NOT NULL,
        temperature_c_offset DOUBLE DEFAULT 0,
        humidity_pct_offset DOUBLE DEFAULT 0,
        pressure_hpa_offset DOUBLE DEFAULT 0,
        eco2_ppm_offset INT DEFAULT 0,
        tvoc_ppb_offset INT DEFAULT 0,
        pm25_ugm3_offset DOUBLE DEFAULT 0,
        sample_count INT DEFAULT 0,
        calibrated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_calibrations_node FOREIGN KEY (node_id) REFERENCES nodes(id) ON DELETE CASCADE
      )
    `);
    console.log("[MIGRATION] Created calibrations table");

    // Add calibration_id to nodes
    await conn.query("ALTER TABLE nodes ADD COLUMN calibration_id INT NULL");
    await conn.query("ALTER TABLE nodes ADD CONSTRAINT fk_nodes_calibration FOREIGN KEY (calibration_id) REFERENCES calibrations(id) ON DELETE SET NULL");
    console.log("[MIGRATION] Added calibration_id to nodes");

    console.log("[MIGRATION] 002-calibration applied successfully!");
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
