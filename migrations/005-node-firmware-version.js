/**
 * Migration: 005-node-firmware-version
 * Adds firmware_version and firmware_updated_at columns to nodes table
 * so we can track what firmware each node is currently running.
 *
 * Usage: node migrations/005-node-firmware-version.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if already applied
    const [cols] = await conn.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='nodes' AND COLUMN_NAME='firmware_version'",
      [process.env.DB_NAME]
    );
    if (cols.length > 0) {
      console.log("[MIGRATION] 005-node-firmware-version already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 005-node-firmware-version...");

    await conn.query(
      "ALTER TABLE nodes ADD COLUMN firmware_version VARCHAR(32) NULL DEFAULT NULL"
    );
    console.log("[MIGRATION] Added firmware_version column to nodes");

    await conn.query(
      "ALTER TABLE nodes ADD COLUMN firmware_updated_at TIMESTAMP NULL DEFAULT NULL"
    );
    console.log("[MIGRATION] Added firmware_updated_at column to nodes");

    console.log("[MIGRATION] 005-node-firmware-version applied successfully!");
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
