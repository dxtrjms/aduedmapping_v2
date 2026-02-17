const express = require("express");
const router = express.Router();
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

/** Compute polygon area via shoelace formula */
function shoelaceArea(points) {
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
}

// GET /api/rooms?canvas_id=X
router.get("/", async (req, res) => {
  try {
    const canvasId = req.query.canvas_id ? parseInt(req.query.canvas_id, 10) : null;
    let sql = "SELECT * FROM rooms";
    const args = [];
    if (canvasId) {
      sql += " WHERE canvas_id=?";
      args.push(canvasId);
    }
    sql += " ORDER BY id ASC";
    const [rooms] = await pool.query(sql, args);
    for (const r of rooms) {
      if (r.boundary && typeof r.boundary === "string") {
        try { r.boundary = JSON.parse(r.boundary); } catch {}
      }
    }
    res.json({ ok: true, rooms });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// GET /api/rooms/:id/stats
router.get("/:id/stats", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [roomRows] = await pool.query("SELECT * FROM rooms WHERE id=?", [id]);
    if (!roomRows.length) return res.status(404).json({ ok: false, error: "Room not found" });

    // Get nodes in this room
    const [nodes] = await pool.query("SELECT id FROM nodes WHERE room_id=?", [id]);
    if (nodes.length === 0) {
      return res.json({ ok: true, stats: { node_count: 0 } });
    }

    const nodeIds = nodes.map((n) => n.id);
    // Get latest reading for each node
    const placeholders = nodeIds.map(() => "?").join(",");
    const [readings] = await pool.query(
      `SELECT r.* FROM readings r
       INNER JOIN (
         SELECT node_id, MAX(ts) as max_ts FROM readings
         WHERE node_id IN (${placeholders})
         GROUP BY node_id
       ) latest ON r.node_id = latest.node_id AND r.ts = latest.max_ts`,
      nodeIds
    );

    const stats = { node_count: nodes.length };
    const fields = ["temperature_c", "humidity_pct", "pressure_hpa", "eco2_ppm", "tvoc_ppb", "pm25_ugm3"];
    for (const field of fields) {
      const values = readings.map((r) => r[field]).filter((v) => v != null);
      if (values.length > 0) {
        stats[field] = {
          avg: values.reduce((a, b) => a + b, 0) / values.length,
          min: Math.min(...values),
          max: Math.max(...values),
        };
      }
    }

    res.json({ ok: true, stats });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// POST /api/rooms
router.post("/", async (req, res) => {
  try {
    const { canvas_id, name, color, boundary } = req.body;
    if (!canvas_id || !name || !Array.isArray(boundary) || boundary.length < 3) {
      return res.status(400).json({ ok: false, error: "canvas_id, name, and boundary (3+ points) required" });
    }
    const area = shoelaceArea(boundary);
    const [result] = await pool.query(
      "INSERT INTO rooms (canvas_id, name, color, boundary, area) VALUES (?,?,?,?,?)",
      [canvas_id, name, color || "#3b82f6", JSON.stringify(boundary), area]
    );
    const [rows] = await pool.query("SELECT * FROM rooms WHERE id=?", [result.insertId]);
    const room = rows[0];
    if (room.boundary && typeof room.boundary === "string") {
      try { room.boundary = JSON.parse(room.boundary); } catch {}
    }
    res.json({ ok: true, room });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// PUT /api/rooms/:id
router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, color, boundary } = req.body;
    const updates = [];
    const args = [];

    if (name !== undefined) { updates.push("name=?"); args.push(name); }
    if (color !== undefined) { updates.push("color=?"); args.push(color); }
    if (boundary !== undefined) {
      if (!Array.isArray(boundary) || boundary.length < 3) {
        return res.status(400).json({ ok: false, error: "boundary must have 3+ points" });
      }
      updates.push("boundary=?");
      args.push(JSON.stringify(boundary));
      updates.push("area=?");
      args.push(shoelaceArea(boundary));
    }

    if (updates.length === 0) {
      return res.status(400).json({ ok: false, error: "No fields to update" });
    }

    args.push(id);
    await pool.query(`UPDATE rooms SET ${updates.join(", ")} WHERE id=?`, args);
    const [rows] = await pool.query("SELECT * FROM rooms WHERE id=?", [id]);
    if (!rows.length) return res.status(404).json({ ok: false, error: "Room not found" });
    const room = rows[0];
    if (room.boundary && typeof room.boundary === "string") {
      try { room.boundary = JSON.parse(room.boundary); } catch {}
    }
    res.json({ ok: true, room });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// DELETE /api/rooms/:id
router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [result] = await pool.query("DELETE FROM rooms WHERE id=?", [id]);
    if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Room not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

module.exports = router;
