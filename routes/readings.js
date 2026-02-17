const express = require("express");
const router = express.Router();
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

// GET /api/readings/latest — most recent reading per active node
// ?calibrated=true (default) applies calibration offsets
router.get("/latest", async (req, res) => {
  try {
    const calibrated = req.query.calibrated !== "false";

    if (calibrated) {
      const [rows] = await pool.query(
        `SELECT r.node_id, r.ts,
                r.temperature_c + COALESCE(c.temperature_c_offset, 0) AS temperature_c,
                r.humidity_pct + COALESCE(c.humidity_pct_offset, 0) AS humidity_pct,
                r.pressure_hpa + COALESCE(c.pressure_hpa_offset, 0) AS pressure_hpa,
                r.eco2_ppm + COALESCE(c.eco2_ppm_offset, 0) AS eco2_ppm,
                r.tvoc_ppb + COALESCE(c.tvoc_ppb_offset, 0) AS tvoc_ppb,
                r.pm25_ugm3 + COALESCE(c.pm25_ugm3_offset, 0) AS pm25_ugm3,
                r.battery_pct, r.battery_v
         FROM readings r
         INNER JOIN (
           SELECT node_id, MAX(ts) AS max_ts FROM readings
           WHERE (raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(raw_json, '$.mode')) != 'calibration')
           GROUP BY node_id
         ) latest ON r.node_id = latest.node_id AND r.ts = latest.max_ts
         INNER JOIN nodes n ON r.node_id = n.id AND n.is_active = 1
         LEFT JOIN calibrations c ON n.calibration_id = c.id
         WHERE (r.raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) != 'calibration')
         ORDER BY r.node_id ASC`
      );
      res.json({ ok: true, rows });
    } else {
      const [rows] = await pool.query(
        `SELECT r.node_id, r.ts, r.temperature_c, r.humidity_pct, r.pressure_hpa,
                r.eco2_ppm, r.tvoc_ppb, r.pm25_ugm3, r.battery_pct, r.battery_v
         FROM readings r
         INNER JOIN (
           SELECT node_id, MAX(ts) AS max_ts FROM readings
           WHERE (raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(raw_json, '$.mode')) != 'calibration')
           GROUP BY node_id
         ) latest ON r.node_id = latest.node_id AND r.ts = latest.max_ts
         INNER JOIN nodes n ON r.node_id = n.id AND n.is_active = 1
         WHERE (r.raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) != 'calibration')
         ORDER BY r.node_id ASC`
      );
      res.json({ ok: true, rows });
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// GET /api/readings?node_id&from&to&calibrated
router.get("/", async (req, res) => {
  try {
    const node_id = parseInt(req.query.node_id, 10);
    const from = req.query.from || null;
    const to = req.query.to || null;
    const calibrated = req.query.calibrated !== "false";

    if (!node_id) return res.status(400).json({ ok: false, error: "node_id required" });

    let sql;
    const args = [];

    if (calibrated) {
      sql = `SELECT r.ts, r.battery_pct, r.battery_v,
                    r.temperature_c + COALESCE(c.temperature_c_offset, 0) AS temperature_c,
                    r.humidity_pct + COALESCE(c.humidity_pct_offset, 0) AS humidity_pct,
                    r.pressure_hpa + COALESCE(c.pressure_hpa_offset, 0) AS pressure_hpa,
                    r.eco2_ppm + COALESCE(c.eco2_ppm_offset, 0) AS eco2_ppm,
                    r.tvoc_ppb + COALESCE(c.tvoc_ppb_offset, 0) AS tvoc_ppb,
                    r.pm25_ugm3 + COALESCE(c.pm25_ugm3_offset, 0) AS pm25_ugm3
             FROM readings r
             JOIN nodes n ON r.node_id = n.id
             LEFT JOIN calibrations c ON n.calibration_id = c.id
             WHERE r.node_id=?
               AND (r.raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) != 'calibration')`;
      args.push(node_id);
    } else {
      sql = `SELECT ts, battery_pct, battery_v, temperature_c, humidity_pct, pressure_hpa, eco2_ppm, tvoc_ppb, pm25_ugm3
             FROM readings
             WHERE node_id=?
               AND (raw_json IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(raw_json, '$.mode')) != 'calibration')`;
      args.push(node_id);
    }

    if (from) { sql += " AND ts >= ?"; args.push(from); }
    if (to) { sql += " AND ts <= ?"; args.push(to); }

    sql += " ORDER BY ts ASC LIMIT 2000";
    const [rows] = await pool.query(sql, args);
    res.json({ ok: true, rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

module.exports = router;
