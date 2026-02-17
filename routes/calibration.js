const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

// POST /api/calibration/start — start a new calibration session
router.post("/start", async (req, res) => {
  try {
    // Check no session is already active
    const [active] = await pool.query(
      "SELECT id FROM calibration_sessions WHERE status='active' LIMIT 1"
    );
    if (active.length) {
      return res.status(409).json({ ok: false, error: "A calibration session is already active" });
    }

    const sessionId = crypto.randomBytes(16).toString("hex");
    const durationMinutes = parseInt(req.body.duration_minutes, 10) || 5;

    await pool.query(
      "INSERT INTO calibration_sessions (session_id, duration_minutes) VALUES (?,?)",
      [sessionId, durationMinutes]
    );

    const [rows] = await pool.query(
      "SELECT * FROM calibration_sessions WHERE session_id=?",
      [sessionId]
    );

    res.json({ ok: true, session: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// POST /api/calibration/stop — stop active session and compute offsets
router.post("/stop", async (req, res) => {
  try {
    const [active] = await pool.query(
      "SELECT * FROM calibration_sessions WHERE status='active' LIMIT 1"
    );
    if (!active.length) {
      return res.status(404).json({ ok: false, error: "No active calibration session" });
    }

    const session = active[0];

    // Mark session as completed
    await pool.query(
      "UPDATE calibration_sessions SET status='completed', stopped_at=NOW() WHERE id=?",
      [session.id]
    );

    // Find all calibration readings within the session time window
    // These are readings where raw_json contains "calibration" mode, received during the session
    const [readings] = await pool.query(
      `SELECT r.node_id, r.temperature_c, r.humidity_pct, r.pressure_hpa,
              r.eco2_ppm, r.tvoc_ppb, r.pm25_ugm3
       FROM readings r
       WHERE r.ts >= ? AND r.ts <= NOW()
         AND JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) = 'calibration'`,
      [session.started_at]
    );

    if (readings.length === 0) {
      return res.json({ ok: true, session, offsets: [], message: "No calibration readings found" });
    }

    // Group by node
    const nodeReadings = {};
    for (const r of readings) {
      if (!nodeReadings[r.node_id]) nodeReadings[r.node_id] = [];
      nodeReadings[r.node_id].push(r);
    }

    // Compute grand average across ALL nodes (the reference value)
    const sensorKeys = ["temperature_c", "humidity_pct", "pressure_hpa", "eco2_ppm", "tvoc_ppb", "pm25_ugm3"];
    const grandSum = {};
    const grandCount = {};
    for (const key of sensorKeys) {
      grandSum[key] = 0;
      grandCount[key] = 0;
    }

    for (const r of readings) {
      for (const key of sensorKeys) {
        if (r[key] !== null && r[key] !== undefined) {
          grandSum[key] += r[key];
          grandCount[key]++;
        }
      }
    }

    const grandAvg = {};
    for (const key of sensorKeys) {
      grandAvg[key] = grandCount[key] > 0 ? grandSum[key] / grandCount[key] : 0;
    }

    // Compute per-node averages and offsets
    const offsets = [];
    for (const [nodeIdStr, nodeData] of Object.entries(nodeReadings)) {
      const nodeId = parseInt(nodeIdStr, 10);
      const nodeSum = {};
      const nodeCount = {};
      for (const key of sensorKeys) {
        nodeSum[key] = 0;
        nodeCount[key] = 0;
      }

      for (const r of nodeData) {
        for (const key of sensorKeys) {
          if (r[key] !== null && r[key] !== undefined) {
            nodeSum[key] += r[key];
            nodeCount[key]++;
          }
        }
      }

      const nodeAvg = {};
      const nodeOffset = {};
      for (const key of sensorKeys) {
        nodeAvg[key] = nodeCount[key] > 0 ? nodeSum[key] / nodeCount[key] : 0;
        nodeOffset[key] = grandAvg[key] - nodeAvg[key];
      }

      // Insert calibration record
      const [result] = await pool.query(
        `INSERT INTO calibrations
          (node_id, session_id, temperature_c_offset, humidity_pct_offset, pressure_hpa_offset,
           eco2_ppm_offset, tvoc_ppb_offset, pm25_ugm3_offset, sample_count)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [
          nodeId, session.session_id,
          nodeOffset.temperature_c,
          nodeOffset.humidity_pct,
          nodeOffset.pressure_hpa,
          Math.round(nodeOffset.eco2_ppm),
          Math.round(nodeOffset.tvoc_ppb),
          nodeOffset.pm25_ugm3,
          nodeData.length
        ]
      );

      // Set this calibration as active for the node
      await pool.query(
        "UPDATE nodes SET calibration_id=? WHERE id=?",
        [result.insertId, nodeId]
      );

      offsets.push({
        node_id: nodeId,
        calibration_id: result.insertId,
        sample_count: nodeData.length,
        offsets: {
          temperature_c: nodeOffset.temperature_c,
          humidity_pct: nodeOffset.humidity_pct,
          pressure_hpa: nodeOffset.pressure_hpa,
          eco2_ppm: Math.round(nodeOffset.eco2_ppm),
          tvoc_ppb: Math.round(nodeOffset.tvoc_ppb),
          pm25_ugm3: nodeOffset.pm25_ugm3
        }
      });
    }

    // Delete calibration readings now that offsets have been computed
    await pool.query(
      `DELETE FROM readings
       WHERE ts >= ? AND ts <= NOW()
         AND JSON_UNQUOTE(JSON_EXTRACT(raw_json, '$.mode')) = 'calibration'`,
      [session.started_at]
    );

    res.json({ ok: true, session: { ...session, status: "completed" }, offsets });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// GET /api/calibration/live-nodes — nodes sending calibration data in last 60s (pre-session discovery)
router.get("/live-nodes", async (req, res) => {
  try {
    const [nodes] = await pool.query(
      `SELECT r.node_id, n.name, n.device_id,
              COUNT(*) AS sample_count,
              MAX(r.ts) AS last_seen
       FROM readings r
       JOIN nodes n ON r.node_id = n.id
       WHERE r.ts >= DATE_SUB(NOW(), INTERVAL 60 SECOND)
         AND JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) = 'calibration'
       GROUP BY r.node_id, n.name, n.device_id`
    );
    res.json({ ok: true, nodes });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// GET /api/calibration/active — get currently running session
// Auto-completes the session if duration has elapsed
router.get("/active", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM calibration_sessions WHERE status='active' LIMIT 1"
    );

    if (!rows.length) {
      return res.json({ ok: true, session: null });
    }

    const session = rows[0];

    // Check if duration has elapsed — auto-complete if so
    const startedAt = new Date(session.started_at).getTime();
    const durationMs = session.duration_minutes * 60 * 1000;
    if (Date.now() - startedAt >= durationMs) {
      // Auto-stop: compute offsets just like POST /stop does
      await pool.query(
        "UPDATE calibration_sessions SET status='completed', stopped_at=NOW() WHERE id=?",
        [session.id]
      );

      // Find calibration readings
      const [readings] = await pool.query(
        `SELECT r.node_id, r.temperature_c, r.humidity_pct, r.pressure_hpa,
                r.eco2_ppm, r.tvoc_ppb, r.pm25_ugm3
         FROM readings r
         WHERE r.ts >= ? AND r.ts <= NOW()
           AND JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) = 'calibration'`,
        [session.started_at]
      );

      if (readings.length > 0) {
        // Compute grand average
        const sensorKeys = ["temperature_c", "humidity_pct", "pressure_hpa", "eco2_ppm", "tvoc_ppb", "pm25_ugm3"];
        const grandSum = {}, grandCount = {};
        for (const key of sensorKeys) { grandSum[key] = 0; grandCount[key] = 0; }
        for (const r of readings) {
          for (const key of sensorKeys) {
            if (r[key] !== null && r[key] !== undefined) {
              grandSum[key] += r[key]; grandCount[key]++;
            }
          }
        }
        const grandAvg = {};
        for (const key of sensorKeys) {
          grandAvg[key] = grandCount[key] > 0 ? grandSum[key] / grandCount[key] : 0;
        }

        // Per-node offsets
        const nodeReadings = {};
        for (const r of readings) {
          if (!nodeReadings[r.node_id]) nodeReadings[r.node_id] = [];
          nodeReadings[r.node_id].push(r);
        }

        for (const [nodeIdStr, nodeData] of Object.entries(nodeReadings)) {
          const nodeId = parseInt(nodeIdStr, 10);
          const nodeSum = {}, nodeCount = {};
          for (const key of sensorKeys) { nodeSum[key] = 0; nodeCount[key] = 0; }
          for (const r of nodeData) {
            for (const key of sensorKeys) {
              if (r[key] !== null && r[key] !== undefined) {
                nodeSum[key] += r[key]; nodeCount[key]++;
              }
            }
          }
          const nodeOffset = {};
          for (const key of sensorKeys) {
            const nodeAvg = nodeCount[key] > 0 ? nodeSum[key] / nodeCount[key] : 0;
            nodeOffset[key] = grandAvg[key] - nodeAvg;
          }

          const [result] = await pool.query(
            `INSERT INTO calibrations
              (node_id, session_id, temperature_c_offset, humidity_pct_offset, pressure_hpa_offset,
               eco2_ppm_offset, tvoc_ppb_offset, pm25_ugm3_offset, sample_count)
             VALUES (?,?,?,?,?,?,?,?,?)`,
            [nodeId, session.session_id, nodeOffset.temperature_c, nodeOffset.humidity_pct,
             nodeOffset.pressure_hpa, Math.round(nodeOffset.eco2_ppm),
             Math.round(nodeOffset.tvoc_ppb), nodeOffset.pm25_ugm3, nodeData.length]
          );
          await pool.query("UPDATE nodes SET calibration_id=? WHERE id=?", [result.insertId, nodeId]);
        }

        // Delete calibration readings
        await pool.query(
          `DELETE FROM readings WHERE ts >= ? AND ts <= NOW()
             AND JSON_UNQUOTE(JSON_EXTRACT(raw_json, '$.mode')) = 'calibration'`,
          [session.started_at]
        );
      }

      console.log("[CALIBRATION] Session auto-completed after %d minutes", session.duration_minutes);
      return res.json({ ok: true, session: null, autoCompleted: true });
    }

    // Session still active — return it with connected nodes
    const [nodes] = await pool.query(
      `SELECT r.node_id, n.name, n.device_id,
              COUNT(*) AS sample_count,
              MAX(r.ts) AS last_seen,
              AVG(r.temperature_c) AS avg_temp,
              AVG(r.humidity_pct) AS avg_humidity,
              AVG(r.pressure_hpa) AS avg_pressure,
              AVG(r.eco2_ppm) AS avg_eco2,
              AVG(r.tvoc_ppb) AS avg_tvoc,
              AVG(r.pm25_ugm3) AS avg_pm25
       FROM readings r
       JOIN nodes n ON r.node_id = n.id
       WHERE r.ts >= ?
         AND JSON_UNQUOTE(JSON_EXTRACT(r.raw_json, '$.mode')) = 'calibration'
       GROUP BY r.node_id, n.name, n.device_id`,
      [session.started_at]
    );

    res.json({ ok: true, session, nodes });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// GET /api/calibration/sessions — list all sessions
router.get("/sessions", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT cs.*,
              (SELECT COUNT(DISTINCT c.node_id) FROM calibrations c WHERE c.session_id = cs.session_id) AS node_count
       FROM calibration_sessions cs
       ORDER BY cs.started_at DESC`
    );
    res.json({ ok: true, sessions: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// GET /api/calibration/sessions/:id — session details with offsets
router.get("/sessions/:id", async (req, res) => {
  try {
    const [sessions] = await pool.query(
      "SELECT * FROM calibration_sessions WHERE id=?",
      [req.params.id]
    );
    if (!sessions.length) {
      return res.status(404).json({ ok: false, error: "Session not found" });
    }

    const session = sessions[0];
    const [calibrations] = await pool.query(
      `SELECT c.*, n.name AS node_name, n.device_id
       FROM calibrations c
       JOIN nodes n ON c.node_id = n.id
       WHERE c.session_id=?`,
      [session.session_id]
    );

    res.json({ ok: true, session, calibrations });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

// DELETE /api/calibration/sessions/:id — delete a session
router.delete("/sessions/:id", async (req, res) => {
  try {
    const [sessions] = await pool.query(
      "SELECT session_id FROM calibration_sessions WHERE id=?",
      [req.params.id]
    );
    if (!sessions.length) {
      return res.status(404).json({ ok: false, error: "Session not found" });
    }

    const sessionId = sessions[0].session_id;

    // Clear calibration_id from nodes that reference calibrations from this session
    await pool.query(
      `UPDATE nodes SET calibration_id = NULL
       WHERE calibration_id IN (SELECT id FROM calibrations WHERE session_id=?)`,
      [sessionId]
    );

    // Delete calibrations for this session
    await pool.query("DELETE FROM calibrations WHERE session_id=?", [sessionId]);

    // Delete the session
    await pool.query("DELETE FROM calibration_sessions WHERE id=?", [req.params.id]);

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "server_error" });
  }
});

module.exports = router;
