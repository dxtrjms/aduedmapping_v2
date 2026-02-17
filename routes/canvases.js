const express = require("express");
const router = express.Router();
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

// GET /api/canvases
router.get("/", async (req, res) => {
  try {
    const [canvases] = await pool.query("SELECT * FROM canvases ORDER BY floor_order ASC, id ASC");
    res.json({ ok: true, canvases });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// POST /api/canvases
router.post("/", async (req, res) => {
  try {
    const { name, width, height, floor_order, floor_height, wall_height, slab_thickness } = req.body;
    if (!name || typeof width !== "number" || typeof height !== "number") {
      return res.status(400).json({ ok: false, error: "name, width, height required" });
    }
    // Auto-assign floor_order if not provided
    let order = floor_order;
    if (order === undefined || order === null) {
      const [maxRows] = await pool.query("SELECT COALESCE(MAX(floor_order), -1) + 1 AS next_order FROM canvases");
      order = maxRows[0].next_order;
    }
    const [result] = await pool.query(
      "INSERT INTO canvases (name, width, height, floor_order, floor_height, wall_height, slab_thickness) VALUES (?,?,?,?,?,?,?)",
      [name, width, height, order, floor_height ?? 3.3, wall_height ?? 3.0, slab_thickness ?? 0.3]
    );
    const [rows] = await pool.query("SELECT * FROM canvases WHERE id=?", [result.insertId]);
    res.json({ ok: true, canvas: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// PUT /api/canvases/reorder — accept {order: [id1, id2, ...]}
router.put("/reorder", async (req, res) => {
  let conn;
  try {
    const { order } = req.body;
    if (!Array.isArray(order)) {
      return res.status(400).json({ ok: false, error: "order must be an array of canvas ids" });
    }
    conn = await pool.getConnection();
    await conn.beginTransaction();
    for (let i = 0; i < order.length; i++) {
      await conn.query("UPDATE canvases SET floor_order=? WHERE id=?", [i, order[i]]);
    }
    await conn.commit();
    const [canvases] = await pool.query("SELECT * FROM canvases ORDER BY floor_order ASC, id ASC");
    res.json({ ok: true, canvases });
  } catch (e) {
    if (conn) await conn.rollback();
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/canvases/:id/copy — deep-copy floor
router.post("/:id/copy", async (req, res) => {
  let conn;
  try {
    const id = parseInt(req.params.id, 10);
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [srcRows] = await conn.query("SELECT * FROM canvases WHERE id=?", [id]);
    if (!srcRows.length) {
      await conn.rollback();
      return res.status(404).json({ ok: false, error: "Canvas not found" });
    }
    const src = srcRows[0];

    // Get next floor_order
    const [maxRows] = await conn.query("SELECT COALESCE(MAX(floor_order), -1) + 1 AS next_order FROM canvases");
    const nextOrder = maxRows[0].next_order;

    // Copy canvas
    const [canvasResult] = await conn.query(
      "INSERT INTO canvases (name, width, height, floor_order, floor_height, wall_height, slab_thickness) VALUES (?,?,?,?,?,?,?)",
      [src.name + " (copy)", src.width, src.height, nextOrder, src.floor_height, src.wall_height, src.slab_thickness]
    );
    const newCanvasId = canvasResult.insertId;

    // Copy walls
    const [walls] = await conn.query("SELECT * FROM walls WHERE canvas_id=?", [id]);
    const wallIdMap = {};
    for (const w of walls) {
      const wPoints = w.points ? (typeof w.points === "string" ? w.points : JSON.stringify(w.points)) : null;
      const [wr] = await conn.query(
        "INSERT INTO walls (canvas_id, type, x1, y1, x2, y2, points) VALUES (?,?,?,?,?,?,?)",
        [newCanvasId, w.type || "line", w.x1, w.y1, w.x2, w.y2, wPoints]
      );
      wallIdMap[w.id] = wr.insertId;
    }

    // Copy canvas_elements
    const [elements] = await conn.query("SELECT * FROM canvas_elements WHERE canvas_id=?", [id]);
    for (const el of elements) {
      await conn.query(
        `INSERT INTO canvas_elements (canvas_id, type, x, y, width, height, radius, points, text, icon,
         fill_color, stroke_color, stroke_width, font_size, rotation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [newCanvasId, el.type, el.x, el.y, el.width, el.height, el.radius,
         el.points ? (typeof el.points === "string" ? el.points : JSON.stringify(el.points)) : null,
         el.text, el.icon, el.fill_color, el.stroke_color, el.stroke_width, el.font_size, el.rotation]
      );
    }

    // Copy rooms
    const [rooms] = await conn.query("SELECT * FROM rooms WHERE canvas_id=?", [id]);
    for (const r of rooms) {
      await conn.query(
        "INSERT INTO rooms (canvas_id, name, color, boundary, area) VALUES (?,?,?,?,?)",
        [newCanvasId, r.name, r.color,
         typeof r.boundary === "string" ? r.boundary : JSON.stringify(r.boundary),
         r.area]
      );
    }

    // Copy building_elements
    const [bElements] = await conn.query("SELECT * FROM building_elements WHERE canvas_id=?", [id]);
    for (const be of bElements) {
      const newWallId = be.wall_id ? (wallIdMap[be.wall_id] || null) : null;
      await conn.query(
        `INSERT INTO building_elements (canvas_id, type, x, y, width, height, rotation, wall_id, properties)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [newCanvasId, be.type, be.x, be.y, be.width, be.height, be.rotation, newWallId,
         be.properties ? (typeof be.properties === "string" ? be.properties : JSON.stringify(be.properties)) : null]
      );
    }

    await conn.commit();
    const [newCanvas] = await pool.query("SELECT * FROM canvases WHERE id=?", [newCanvasId]);
    res.json({ ok: true, canvas: newCanvas[0] });
  } catch (e) {
    if (conn) await conn.rollback();
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/canvases/:id/export
router.get("/:id/export", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [canvasRows] = await pool.query("SELECT * FROM canvases WHERE id=?", [id]);
    if (!canvasRows.length) return res.status(404).json({ ok: false, error: "Canvas not found" });
    const canvas = canvasRows[0];

    const [elements] = await pool.query(
      "SELECT type, x, y, width, height, radius, points, text, icon, fill_color, stroke_color, stroke_width, font_size, rotation FROM canvas_elements WHERE canvas_id=? ORDER BY id ASC",
      [id]
    );
    for (const el of elements) {
      if (el.points && typeof el.points === "string") {
        try { el.points = JSON.parse(el.points); } catch {}
      }
    }

    const [walls] = await pool.query(
      "SELECT type, x1, y1, x2, y2, points FROM walls WHERE canvas_id=? ORDER BY id ASC",
      [id]
    );
    for (const w of walls) {
      if (w.points && typeof w.points === "string") {
        try { w.points = JSON.parse(w.points); } catch {}
      }
    }

    const [nodes] = await pool.query(
      "SELECT device_id, name, x, y, coverage_radius, point_size FROM nodes WHERE canvas_id=? ORDER BY name ASC",
      [id]
    );

    const [rooms] = await pool.query(
      "SELECT name, color, boundary, area FROM rooms WHERE canvas_id=? ORDER BY id ASC",
      [id]
    );
    for (const r of rooms) {
      if (r.boundary && typeof r.boundary === "string") {
        try { r.boundary = JSON.parse(r.boundary); } catch {}
      }
    }

    const [buildingElements] = await pool.query(
      "SELECT type, x, y, width, height, rotation, properties FROM building_elements WHERE canvas_id=? ORDER BY id ASC",
      [id]
    );
    for (const be of buildingElements) {
      if (be.properties && typeof be.properties === "string") {
        try { be.properties = JSON.parse(be.properties); } catch {}
      }
    }

    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      canvas: {
        name: canvas.name, width: canvas.width, height: canvas.height,
        floor_order: canvas.floor_order, floor_height: canvas.floor_height,
        wall_height: canvas.wall_height, slab_thickness: canvas.slab_thickness,
      },
      elements,
      walls,
      nodes,
      rooms,
      buildingElements,
    };

    const filename = canvas.name.replace(/[^a-zA-Z0-9_-]/g, "_") + ".json";
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Type", "application/json");
    res.json(payload);
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// POST /api/canvases/import
router.post("/import", async (req, res) => {
  let conn;
  try {
    const data = req.body;
    if (!data || (data.version !== 1 && data.version !== 2) || !data.canvas) {
      return res.status(400).json({ ok: false, error: "Invalid canvas file format" });
    }
    const { canvas, elements, walls, nodes, rooms, buildingElements } = data;
    if (!canvas.name || typeof canvas.width !== "number" || typeof canvas.height !== "number") {
      return res.status(400).json({ ok: false, error: "Canvas must have name, width, height" });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    // Get next floor_order
    const [maxRows] = await conn.query("SELECT COALESCE(MAX(floor_order), -1) + 1 AS next_order FROM canvases");
    const nextOrder = maxRows[0].next_order;

    // Create canvas
    const [canvasResult] = await conn.query(
      "INSERT INTO canvases (name, width, height, floor_order, floor_height, wall_height, slab_thickness) VALUES (?,?,?,?,?,?,?)",
      [canvas.name + " (imported)", canvas.width, canvas.height,
       canvas.floor_order ?? nextOrder, canvas.floor_height ?? 3.3,
       canvas.wall_height ?? 3.0, canvas.slab_thickness ?? 0.3]
    );
    const canvasId = canvasResult.insertId;

    // Insert elements
    if (Array.isArray(elements)) {
      for (const el of elements) {
        await conn.query(
          `INSERT INTO canvas_elements
           (canvas_id, type, x, y, width, height, radius, points, text, icon,
            fill_color, stroke_color, stroke_width, font_size, rotation)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [canvasId, el.type, el.x, el.y, el.width || null, el.height || null,
           el.radius || null, el.points ? JSON.stringify(el.points) : null,
           el.text || null, el.icon || null,
           el.fill_color || "#3b82f6", el.stroke_color || "#1e3a5f",
           el.stroke_width ?? 2, el.font_size ?? 14, el.rotation ?? 0]
        );
      }
    }

    // Insert walls
    if (Array.isArray(walls)) {
      for (const w of walls) {
        const wType = w.type || "line";
        const wPoints = w.points ? JSON.stringify(w.points) : null;
        await conn.query(
          "INSERT INTO walls (canvas_id, type, x1, y1, x2, y2, points) VALUES (?,?,?,?,?,?,?)",
          [canvasId, wType, w.x1 ?? null, w.y1 ?? null, w.x2 ?? null, w.y2 ?? null, wPoints]
        );
      }
    }

    // Insert rooms
    if (Array.isArray(rooms)) {
      for (const r of rooms) {
        await conn.query(
          "INSERT INTO rooms (canvas_id, name, color, boundary, area) VALUES (?,?,?,?,?)",
          [canvasId, r.name, r.color || "#3b82f6",
           JSON.stringify(r.boundary), r.area || null]
        );
      }
    }

    // Insert building elements
    if (Array.isArray(buildingElements)) {
      for (const be of buildingElements) {
        await conn.query(
          `INSERT INTO building_elements (canvas_id, type, x, y, width, height, rotation, properties)
           VALUES (?,?,?,?,?,?,?,?)`,
          [canvasId, be.type, be.x, be.y, be.width || 1.0, be.height || 2.1,
           be.rotation || 0, be.properties ? JSON.stringify(be.properties) : null]
        );
      }
    }

    // Match nodes by device_id
    const nodesMatched = [];
    const nodesSkipped = [];
    if (Array.isArray(nodes)) {
      for (const n of nodes) {
        const [existing] = await conn.query(
          "SELECT id FROM nodes WHERE device_id=?", [n.device_id]
        );
        if (existing.length > 0) {
          await conn.query(
            "UPDATE nodes SET x=?, y=?, canvas_id=?, coverage_radius=?, point_size=? WHERE id=?",
            [n.x, n.y, canvasId, n.coverage_radius ?? 15.0, n.point_size ?? 6, existing[0].id]
          );
          nodesMatched.push(n.device_id);
        } else {
          nodesSkipped.push(n.device_id);
        }
      }
    }

    await conn.commit();

    const [newCanvas] = await pool.query("SELECT * FROM canvases WHERE id=?", [canvasId]);
    res.json({ ok: true, canvas: newCanvas[0], nodesMatched, nodesSkipped });
  } catch (e) {
    if (conn) await conn.rollback();
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  } finally {
    if (conn) conn.release();
  }
});

// PUT /api/canvases/:id
router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, width, height, floor_order, floor_height, wall_height, slab_thickness } = req.body;
    const updates = [];
    const args = [];

    if (name !== undefined) { updates.push("name=?"); args.push(name); }
    if (width !== undefined) { updates.push("width=?"); args.push(width); }
    if (height !== undefined) { updates.push("height=?"); args.push(height); }
    if (floor_order !== undefined) { updates.push("floor_order=?"); args.push(floor_order); }
    if (floor_height !== undefined) { updates.push("floor_height=?"); args.push(floor_height); }
    if (wall_height !== undefined) { updates.push("wall_height=?"); args.push(wall_height); }
    if (slab_thickness !== undefined) { updates.push("slab_thickness=?"); args.push(slab_thickness); }

    if (updates.length === 0) {
      return res.status(400).json({ ok: false, error: "No fields to update" });
    }

    args.push(id);
    await pool.query(`UPDATE canvases SET ${updates.join(", ")} WHERE id=?`, args);
    const [rows] = await pool.query("SELECT * FROM canvases WHERE id=?", [id]);
    if (!rows.length) return res.status(404).json({ ok: false, error: "Canvas not found" });
    res.json({ ok: true, canvas: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// DELETE /api/canvases/:id
router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const [result] = await pool.query("DELETE FROM canvases WHERE id=?", [id]);
    if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Canvas not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

module.exports = router;
