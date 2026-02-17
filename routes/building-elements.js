const express = require("express");
const router = express.Router();
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

// GET /api/building-elements?canvas_id=X
router.get("/", async (req, res) => {
  try {
    const canvasId = req.query.canvas_id ? parseInt(req.query.canvas_id, 10) : null;
    let sql = "SELECT * FROM building_elements";
    const args = [];
    if (canvasId) {
      sql += " WHERE canvas_id=?";
      args.push(canvasId);
    }
    sql += " ORDER BY id ASC";
    const [elements] = await pool.query(sql, args);
    for (const el of elements) {
      if (el.properties && typeof el.properties === "string") {
        try { el.properties = JSON.parse(el.properties); } catch {}
      }
    }
    res.json({ ok: true, elements });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// POST /api/building-elements
router.post("/", async (req, res) => {
  try {
    const { canvas_id, type, x, y, width, height, rotation, wall_id, properties } = req.body;
    if (!canvas_id || !type || typeof x !== "number" || typeof y !== "number") {
      return res.status(400).json({ ok: false, error: "canvas_id, type, x, y required" });
    }
    const validTypes = ["door", "window", "stairs", "elevator"];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ ok: false, error: "type must be one of: " + validTypes.join(", ") });
    }
    const [result] = await pool.query(
      `INSERT INTO building_elements (canvas_id, type, x, y, width, height, rotation, wall_id, properties)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [canvas_id, type, x, y, width || 1.0, height || 2.1, rotation || 0, wall_id || null,
       properties ? JSON.stringify(properties) : null]
    );
    const [rows] = await pool.query("SELECT * FROM building_elements WHERE id=?", [result.insertId]);
    const el = rows[0];
    if (el.properties && typeof el.properties === "string") {
      try { el.properties = JSON.parse(el.properties); } catch {}
    }
    res.json({ ok: true, element: el });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// PUT /api/building-elements/:id
router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { type, x, y, width, height, rotation, wall_id, properties } = req.body;
    const updates = [];
    const args = [];

    if (type !== undefined) { updates.push("type=?"); args.push(type); }
    if (x !== undefined) { updates.push("x=?"); args.push(x); }
    if (y !== undefined) { updates.push("y=?"); args.push(y); }
    if (width !== undefined) { updates.push("width=?"); args.push(width); }
    if (height !== undefined) { updates.push("height=?"); args.push(height); }
    if (rotation !== undefined) { updates.push("rotation=?"); args.push(rotation); }
    if (wall_id !== undefined) { updates.push("wall_id=?"); args.push(wall_id); }
    if (properties !== undefined) { updates.push("properties=?"); args.push(JSON.stringify(properties)); }

    if (updates.length === 0) {
      return res.status(400).json({ ok: false, error: "No fields to update" });
    }

    args.push(id);
    await pool.query(`UPDATE building_elements SET ${updates.join(", ")} WHERE id=?`, args);
    const [rows] = await pool.query("SELECT * FROM building_elements WHERE id=?", [id]);
    if (!rows.length) return res.status(404).json({ ok: false, error: "Element not found" });
    const el = rows[0];
    if (el.properties && typeof el.properties === "string") {
      try { el.properties = JSON.parse(el.properties); } catch {}
    }
    res.json({ ok: true, element: el });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// DELETE /api/building-elements/:id
router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [result] = await pool.query("DELETE FROM building_elements WHERE id=?", [id]);
    if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Element not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

module.exports = router;
