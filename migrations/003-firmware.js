/**
 * Migration: 003-firmware
 * Adds firmware_versions table for HTTP OTA updates.
 *
 * Usage: node migrations/003-firmware.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if migration already applied
    const [tables] = await conn.query(
      "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='firmware_versions'",
      [process.env.DB_NAME]
    );
    if (tables.length > 0) {
      console.log("[MIGRATION] 003-firmware already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 003-firmware...");

    await conn.query(`
      CREATE TABLE IF NOT EXISTS firmware_versions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        version VARCHAR(32) NOT NULL UNIQUE,
        filename VARCHAR(255) NOT NULL,
        filesize INT NOT NULL,
        notes TEXT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 0,
        uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log("[MIGRATION] Created firmware_versions table");

    console.log("[MIGRATION] 003-firmware applied successfully!");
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
