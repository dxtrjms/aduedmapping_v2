const express = require("express");
const router = express.Router();
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

const VALID_TYPES = ["line", "polygon", "polyline", "arc", "bezier"];

function validateWallBody(body) {
  const type = body.type || "line";
  if (!VALID_TYPES.includes(type)) {
    return "Invalid wall type";
  }
  if (type === "line") {
    const { x1, y1, x2, y2 } = body;
    if ([x1, y1, x2, y2].some((v) => typeof v !== "number")) {
      return "x1, y1, x2, y2 must all be numbers for line walls";
    }
  } else {
    const { points } = body;
    if (!Array.isArray(points)) {
      return "points must be an array for " + type + " walls";
    }
    if (type === "polygon" && points.length < 3) {
      return "polygon walls require at least 3 points";
    }
    if (type === "polyline" && points.length < 2) {
      return "polyline walls require at least 2 points";
    }
    if (type === "arc" && points.length !== 3) {
      return "arc walls require exactly 3 points";
    }
    if (type === "bezier" && points.length < 2) {
      return "bezier walls require at least 2 points";
    }
  }
  return null;
}

// GET /api/walls?canvas_id=X
router.get("/", async (req, res) => {
  try {
    const canvasId = req.query.canvas_id ? parseInt(req.query.canvas_id, 10) : null;
    let sql = "SELECT * FROM walls";
    const args = [];
    if (canvasId) {
      sql += " WHERE canvas_id=?";
      args.push(canvasId);
    }
    sql += " ORDER BY id ASC";
    const [walls] = await pool.query(sql, args);
    // Parse points JSON
    for (const w of walls) {
      if (w.points && typeof w.points === "string") {
        try { w.points = JSON.parse(w.points); } catch {}
      }
    }
    res.json({ ok: true, walls });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// POST /api/walls
router.post("/", async (req, res) => {
  try {
    const err = validateWallBody(req.body);
    if (err) return res.status(400).json({ ok: false, error: err });

    const type = req.body.type || "line";
    const cid = req.body.canvas_id || 1;

    if (type === "line") {
      const { x1, y1, x2, y2 } = req.body;
      const [result] = await pool.query(
        "INSERT INTO walls (canvas_id, type, x1, y1, x2, y2) VALUES (?,?,?,?,?,?)",
        [cid, "line", x1, y1, x2, y2]
      );
      const [rows] = await pool.query("SELECT * FROM walls WHERE id=?", [result.insertId]);
      res.json({ ok: true, wall: rows[0] });
    } else {
      const pointsJson = JSON.stringify(req.body.points);
      const [result] = await pool.query(
        "INSERT INTO walls (canvas_id, type, points) VALUES (?,?,?)",
        [cid, type, pointsJson]
      );
      const [rows] = await pool.query("SELECT * FROM walls WHERE id=?", [result.insertId]);
      if (rows[0].points && typeof rows[0].points === "string") {
        try { rows[0].points = JSON.parse(rows[0].points); } catch {}
      }
      res.json({ ok: true, wall: rows[0] });
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// PUT /api/walls/:id
router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const type = req.body.type || "line";

    if (type === "line") {
      const { x1, y1, x2, y2 } = req.body;
      if ([x1, y1, x2, y2].some((v) => typeof v !== "number")) {
        return res.status(400).json({ ok: false, error: "x1, y1, x2, y2 must all be numbers" });
      }
      await pool.query("UPDATE walls SET x1=?, y1=?, x2=?, y2=? WHERE id=?", [x1, y1, x2, y2, id]);
    } else {
      const err = validateWallBody(req.body);
      if (err) return res.status(400).json({ ok: false, error: err });
      const pointsJson = JSON.stringify(req.body.points);
      await pool.query("UPDATE walls SET type=?, points=? WHERE id=?", [type, pointsJson, id]);
    }

    const [rows] = await pool.query("SELECT * FROM walls WHERE id=?", [id]);
    if (!rows.length) return res.status(404).json({ ok: false, error: "Wall not found" });
    if (rows[0].points && typeof rows[0].points === "string") {
      try { rows[0].points = JSON.parse(rows[0].points); } catch {}
    }
    res.json({ ok: true, wall: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// DELETE /api/walls/:id
router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [result] = await pool.query("DELETE FROM walls WHERE id=?", [id]);
    if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Wall not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

module.exports = router;
