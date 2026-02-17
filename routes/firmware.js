const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

const FIRMWARE_DIR = path.join(__dirname, "..", "firmware");

// Ensure firmware directory exists
if (!fs.existsSync(FIRMWARE_DIR)) {
  fs.mkdirSync(FIRMWARE_DIR, { recursive: true });
}

// Multer config: disk storage, max 4MB, .bin only
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, FIRMWARE_DIR),
  filename: (req, file, cb) => {
    // Prefix with timestamp to avoid collisions
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith(".bin")) {
      return cb(new Error("Only .bin files are allowed"));
    }
    cb(null, true);
  },
});

// ── Unauthenticated: ESP32 calls these ──

// GET /check — returns active firmware version info
// Accepts optional ?device_id= for per-node targeting
router.get("/check", async (req, res) => {
  try {
    const deviceId = req.query.device_id;

    // If device_id provided, check for per-node target first
    if (deviceId) {
      const [targeted] = await pool.query(
        `SELECT fv.version, fv.filename
         FROM firmware_node_targets fnt
         JOIN firmware_versions fv ON fv.id = fnt.firmware_id
         WHERE fnt.device_id = ?
         LIMIT 1`,
        [deviceId]
      );
      if (targeted.length > 0) {
        const fw = targeted[0];
        const url = `${req.protocol}://${req.get("host")}/api/firmware/download/${fw.filename}`;
        return res.json({ version: fw.version, url });
      }
    }

    // Fall back to global active firmware
    const [rows] = await pool.query(
      "SELECT version, filename FROM firmware_versions WHERE is_active = 1 LIMIT 1"
    );
    if (rows.length === 0) {
      return res.json({ version: null });
    }
    const fw = rows[0];
    const url = `${req.protocol}://${req.get("host")}/api/firmware/download/${fw.filename}`;
    res.json({ version: fw.version, url });
  } catch (err) {
    console.error("[FIRMWARE] check error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// GET /download/:filename — stream .bin file
router.get("/download/:filename", (req, res) => {
  const filename = path.basename(req.params.filename); // prevent path traversal
  const filePath = path.join(FIRMWARE_DIR, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, error: "File not found" });
  }

  const stat = fs.statSync(filePath);
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Length", stat.size);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  fs.createReadStream(filePath).pipe(res);
});

// ── Authenticated: Web UI calls these ──

// GET / — list all firmware versions
router.get("/", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM firmware_versions ORDER BY uploaded_at DESC"
    );
    res.json({ ok: true, versions: rows });
  } catch (err) {
    console.error("[FIRMWARE] list error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// POST /upload — upload .bin + version + notes
router.post("/upload", requireAuth, (req, res) => {
  upload.single("file")(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ ok: false, error: "File too large (max 4MB)" });
      }
      return res.status(400).json({ ok: false, error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ ok: false, error: "No file uploaded" });
    }

    const version = (req.body.version || "").trim();
    if (!version) {
      // Clean up uploaded file
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ ok: false, error: "Version is required" });
    }

    const notes = (req.body.notes || "").trim() || null;

    try {
      const [result] = await pool.query(
        "INSERT INTO firmware_versions (version, filename, filesize, notes) VALUES (?, ?, ?, ?)",
        [version, req.file.filename, req.file.size, notes]
      );

      const [rows] = await pool.query("SELECT * FROM firmware_versions WHERE id = ?", [result.insertId]);
      res.json({ ok: true, firmware: rows[0] });
    } catch (err) {
      // Clean up uploaded file on DB error
      fs.unlinkSync(req.file.path);

      if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ ok: false, error: "Version already exists" });
      }
      console.error("[FIRMWARE] upload error:", err.message);
      res.status(500).json({ ok: false, error: "Internal error" });
    }
  });
});

// PUT /:id/activate — set this version as active
// Body: { mode: "all" } (default) or { mode: "selected", device_ids: [...] }
router.put("/:id/activate", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { mode = "all", device_ids } = req.body || {};

  try {
    // Verify it exists
    const [existing] = await pool.query("SELECT id FROM firmware_versions WHERE id = ?", [id]);
    if (existing.length === 0) {
      return res.status(404).json({ ok: false, error: "Firmware version not found" });
    }

    if (mode === "selected" && Array.isArray(device_ids) && device_ids.length > 0) {
      // Per-node targeting: upsert rows in firmware_node_targets
      for (const deviceId of device_ids) {
        await pool.query(
          `INSERT INTO firmware_node_targets (firmware_id, device_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE firmware_id = VALUES(firmware_id)`,
          [id, deviceId]
        );
      }
    } else {
      // Global activation: clear all per-node targets, set global is_active
      await pool.query("DELETE FROM firmware_node_targets");
      await pool.query("UPDATE firmware_versions SET is_active = 0");
      await pool.query("UPDATE firmware_versions SET is_active = 1 WHERE id = ?", [id]);
    }

    const [rows] = await pool.query("SELECT * FROM firmware_versions WHERE id = ?", [id]);
    res.json({ ok: true, firmware: rows[0] });
  } catch (err) {
    console.error("[FIRMWARE] activate error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// GET /targets — returns per-node firmware assignments + running versions
router.get("/targets", requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT fnt.device_id, fnt.firmware_id, fv.version
       FROM firmware_node_targets fnt
       JOIN firmware_versions fv ON fv.id = fnt.firmware_id`
    );
    const targets = {};
    for (const row of rows) {
      targets[row.device_id] = { firmware_id: row.firmware_id, version: row.version };
    }

    // Get running firmware versions from nodes
    const [nodes] = await pool.query(
      "SELECT device_id, firmware_version, firmware_updated_at FROM nodes WHERE firmware_version IS NOT NULL"
    );
    const nodeVersions = {};
    for (const n of nodes) {
      nodeVersions[n.device_id] = {
        firmware_version: n.firmware_version,
        firmware_updated_at: n.firmware_updated_at,
      };
    }

    res.json({ ok: true, targets, nodeVersions });
  } catch (err) {
    console.error("[FIRMWARE] targets error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// DELETE /targets/:device_id — clear a node's per-node target
router.delete("/targets/:device_id", requireAuth, async (req, res) => {
  try {
    await pool.query("DELETE FROM firmware_node_targets WHERE device_id = ?", [req.params.device_id]);
    res.json({ ok: true });
  } catch (err) {
    console.error("[FIRMWARE] remove target error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// DELETE /:id — delete version + file
router.delete("/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM firmware_versions WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ ok: false, error: "Firmware version not found" });
    }

    const fw = rows[0];

    // Delete DB record (firmware_node_targets cascade-deleted via FK)
    await pool.query("DELETE FROM firmware_versions WHERE id = ?", [id]);

    // Delete file from disk
    const filePath = path.join(FIRMWARE_DIR, fw.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({ ok: true });
  } catch (err) {
    console.error("[FIRMWARE] delete error:", err.message);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

module.exports = router;
