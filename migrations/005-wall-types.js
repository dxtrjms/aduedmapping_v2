/**
 * Migration: 005-wall-types
 * Adds type and points columns to walls table for polygon/polyline/arc/bezier walls.
 *
 * Usage: node migrations/005-wall-types.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const pool = require("../db");

async function run() {
  const conn = await pool.getConnection();
  try {
    // Check if migration already applied
    const [cols] = await conn.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='walls' AND COLUMN_NAME='type'",
      [process.env.DB_NAME]
    );
    if (cols.length > 0) {
      console.log("[MIGRATION] 005-wall-types already applied, skipping.");
      return;
    }

    console.log("[MIGRATION] Applying 005-wall-types...");

    await conn.query("ALTER TABLE walls ADD COLUMN type VARCHAR(20) NOT NULL DEFAULT 'line'");
    console.log("[MIGRATION] Added walls.type column");

    await conn.query("ALTER TABLE walls ADD COLUMN points JSON DEFAULT NULL");
    console.log("[MIGRATION] Added walls.points column");

    // Make x1/y1/x2/y2 nullable (non-line walls use points instead)
    await conn.query("ALTER TABLE walls MODIFY COLUMN x1 DOUBLE DEFAULT NULL");
    await conn.query("ALTER TABLE walls MODIFY COLUMN y1 DOUBLE DEFAULT NULL");
    await conn.query("ALTER TABLE walls MODIFY COLUMN x2 DOUBLE DEFAULT NULL");
    await conn.query("ALTER TABLE walls MODIFY COLUMN y2 DOUBLE DEFAULT NULL");
    console.log("[MIGRATION] Made x1/y1/x2/y2 nullable");

    console.log("[MIGRATION] 005-wall-types applied successfully!");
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
