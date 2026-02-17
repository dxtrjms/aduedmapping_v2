# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
Environmental data monitoring and digital twin floor plan editor for Adamson University Engineering Department. Sensor nodes collect temperature, humidity, pressure, eCO2, TVOC, and PM2.5 data, visualized as heatmaps on interactive floor plan canvases (2D and 3D). The 3D Editor supports full building design with walls, rooms, doors, windows, stairs, elevators, and sensor placement.

## Architecture
- **Backend**: Express 5 (CommonJS) + MariaDB on PC (Ubuntu Server)
- **Frontend**: React 19 SPA (Vite + Tailwind v4) in `client/`
- **2D Canvas**: Raw HTML5 Canvas 2D (not Konva/SVG)
- **3D Editor**: React Three Fiber + Drei (`client/src/components/digital-twin-3d/`)
- **Process Manager**: PM2 (NOT systemd)
- **Reverse Proxy**: nginx port 80 → 3000
- **User/Group**: `aduedmapping`

## Key Commands
```bash
# Build frontend
npm run build                    # from project root (installs client deps + vite build)

# Deploy (restart server)
pm2 restart aduedmapping

# Dev server (frontend only, proxies /api to localhost:3000)
cd client && npm run dev

# Backend server
node server.js                   # requires .env with DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, SESSION_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD

# Run migrations
node migrations/001-3d-editor.js
node migrations/002-calibration.js
node migrations/003-firmware.js
node migrations/004-firmware-targets.js
node migrations/005-wall-types.js

# View logs
pm2 logs aduedmapping
```

## Environment Variables
Required in `.env` at project root:
- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` — MariaDB connection
- `SESSION_SECRET` — Express session secret
- `ADMIN_USERNAME`, `ADMIN_PASSWORD` — Bootstrap admin user on first run
- `PORT` — Server port (default 3000)

## File Structure
```
server.js                  # Express app, mounts routes, serves SPA
db.js                      # MariaDB connection pool (mysql2, timezone +08:00)
schema.sql                 # Database schema (all tables for fresh installs)
migrations/
  001-3d-editor.sql        # Schema migration (rooms, building_elements, floor fields)
  001-3d-editor.js         # Migration runner (idempotent)
  002-calibration.js       # Calibration system migration (calibration_sessions, calibrations, nodes.calibration_id)
  003-firmware.js          # Firmware OTA migration (firmware_versions table)
  004-firmware-targets.js  # Per-node firmware targeting migration (firmware_node_targets table)
  005-wall-types.js        # Wall types migration (type, points columns; nullable x1/y1/x2/y2)
firmware/                  # Uploaded .bin firmware files (gitignored)
Arduino/
  main.ino.ino             # ESP32 firmware with hardcoded DEFAULT_DEVICE_ID (for initial flash)
  ota_firmware.ino          # ESP32 firmware for OTA updates (no hardcoded device_id, reads from NVS)
routes/
  auth.js                  # Login/logout/session
  nodes.js                 # CRUD sensor nodes
  walls.js                 # CRUD walls
  canvases.js              # CRUD canvases + reorder + deep copy + export/import v2
  canvas-elements.js       # CRUD shapes/text/icons
  rooms.js                 # CRUD rooms + area computation + stats aggregation
  building-elements.js     # CRUD building elements (door/window/stairs/elevator)
  readings.js              # Sensor readings (latest + historical, with calibration offset support)
  ingest.js                # Sensor data ingestion endpoint (handles mode:"calibration" payloads)
  calibration.js           # Calibration session management (start/stop/compute offsets)
  firmware.js              # Firmware OTA routes (upload, check, download, activate, delete)
middleware/
  requireAuth.js           # Auth guard (returns 401 JSON)
client/src/
  main.jsx                 # Entry point (ThemeProvider + AuthProvider + Router)
  index.css                # Tailwind v4 imports + dark mode config
  pages/
    DigitalTwinPage.jsx    # 2D digital twin orchestrator
    DigitalTwin3DPage.jsx  # 3D editor orchestrator (toolbar + floor manager + viewport + properties)
    DashboardPage.jsx      # Overview dashboard
    DataTablePage.jsx      # Tabular data view
    NodesPage.jsx          # Node management (with sort controls)
    CalibrationPage.jsx    # Sensor calibration session management
    FirmwarePage.jsx       # Firmware OTA upload and management
    LoginPage.jsx          # Authentication
  components/
    Layout.jsx             # App shell with sidebar + dark mode toggle
    ProtectedRoute.jsx     # Auth guard component
    digital-twin/          # 2D canvas components
      FloorCanvas.jsx      # Core canvas renderer (1050+ lines)
      CanvasToolbar.jsx    # Mode/tool selection toolbar
      CanvasManager.jsx    # Canvas CRUD dropdown
      PropertiesPanel.jsx  # Selected item inspector
      HeatmapSettings.jsx  # Heatmap config controls (shared with 3D)
      SensorSelector.jsx   # Sensor type dropdown
    digital-twin-3d/       # 3D editor components (React Three Fiber)
      SceneCanvas.jsx      # R3F Canvas + camera + lighting + shadows + interaction plane
      FloorLevel.jsx       # Per-floor 3D group (plane + walls + nodes + rooms + elements + heatmap)
      FloorPlane.jsx       # Ground mesh with heatmap texture
      Walls3D.jsx          # Wall meshes with selection + endpoint drag handles
      Nodes3D.jsx          # Sensor node markers with selection + drag-to-move
      Rooms3D.jsx          # Room boundary polygons (ExtrudeGeometry overlays)
      BuildingElements3D.jsx # Door/window/stairs/elevator parametric 3D models
      Elements3D.jsx       # Canvas elements rendered in 3D
      HeatmapPillars3D.jsx # 3D heatmap visualization (colored cylinders at sensor positions)
      AnimatedHeatmap.jsx  # Animated heatmap overlay mesh
      RoomLabels3D.jsx     # Auto-detected room labels (fallback when no DB rooms)
      WallDrawingPreview.jsx   # Ghost wall preview during wall drawing
      RoomDrawingPreview.jsx   # Ghost polygon preview during room drawing
      MeasurementRuler.jsx     # Distance measurement tool (line + label)
      GridHelper3D.jsx     # Snap grid overlay at active floor
      SelectionSystem.jsx  # Keyboard shortcuts (Delete, Escape, G, S, Enter)
      EditorToolbar3D.jsx  # Top toolbar (tools, grid/snap, undo/redo, camera presets)
      FloorManagerPanel.jsx # Left sidebar (floor list, add/delete/copy/reorder)
      PropertiesPanel3D.jsx # Right sidebar (selection details, heatmap, shadows, legend)
      useEditorState.js    # Central editor state (mode, selection, drawing, undo/redo)
      useHeatmapTexture.js # Heatmap texture generation hook
      textures.js          # Texture utilities
    NodeFormModal.jsx       # Create/edit node dialog
    CanvasFormModal.jsx     # Create/edit canvas dialog
  hooks/
    useTheme.jsx           # Dark mode context (localStorage persisted)
    useAuth.jsx            # Auth state context
    useNodes.js            # Nodes CRUD hook
    useWalls.js            # Walls CRUD hook (scoped to canvas)
    useRooms.js            # Rooms CRUD hook (scoped to canvas)
    useBuildingElements.js # Building elements CRUD hook (scoped to canvas)
    useCanvases.js         # Canvases CRUD hook + reorder() + copy()
    useCanvasElements.js   # Elements CRUD hook (scoped to canvas)
    useLatestReadings.js   # Polls latest readings every 30s
    useCalibration.js      # Calibration session management hook
    useFirmware.js         # Firmware OTA management hook
  utils/
    heatmap.js             # IDW interpolation, grid rendering, color mapping, valueToColor
    icons.js               # Floor plan icon draw functions
  api/
    client.js              # Fetch wrapper (GET/POST/PUT/DELETE)
```

## Frontend Routes
- `/login` — public login page
- `/` — dashboard (protected)
- `/data` — data table (protected)
- `/nodes` — node management (protected)
- `/digital-twin` — 2D floor plan editor (protected)
- `/digital-twin-3d` — 3D building editor (protected)
- `/calibration` — sensor calibration (protected)
- `/firmware` — firmware OTA management (protected)

## Important Conventions

### Express 5
- Wildcard routes use `{*path}` syntax (path-to-regexp v8), NOT `*`

### Tailwind v4
- Uses `@import "tailwindcss"` (not `@tailwind` directives)
- Uses `@tailwindcss/vite` plugin
- Dark mode: class-based via `@custom-variant dark (&:where(.dark, .dark *))`
- Always include `dark:` variants when adding styled elements

### JSX Files
- Files containing JSX MUST use `.jsx` extension (Vite requirement)

### Canvas 2D Rendering
- All drawing in FloorCanvas.jsx uses raw Canvas 2D API
- Coordinate system: meters (0 to floorWidth/floorHeight)
- `canvasToMeters()` converts screen coords to floor coords
- Uses `requestAnimationFrame` with dirty flag (`needsRedrawRef`)
- Heatmap computed on offscreen canvas, composited into main canvas

### 3D Editor
- Built with React Three Fiber (`@react-three/fiber`) + Drei (`@react-three/drei`)
- Multiple floors rendered as stacked `FloorLevel` groups with configurable spacing
- Coordinate system: floor meters `(x, y)` map to Three.js world `(x, Y_height, -y)`
- Shares hooks and heatmap config with the 2D view
- `HeatmapSettings` component is shared between 2D and 3D pages
- Editor modes: `select`, `wall`, `room`, `place_sensor`, `place_door`, `place_window`, `place_stairs`, `place_elevator`, `measure`, `delete`
- InteractionPlane must be visible (not `visible={false}`) for Three.js raycasting — use transparent material with `opacity={0}` and `depthWrite={false}`
- THREE.Shape coordinates for ExtrudeGeometry rotated by `-PI/2` on X: use `(x, y)` so world Z becomes `-y`
- OrbitControls disabled during draw modes to prevent orbit from consuming click events
- Shadow/lighting configurable: enable/disable, intensity (0-200%), ambient level (10-150%)

### Vite Dev Proxy
- `client/vite.config.js` proxies `/api` requests to `http://localhost:3000`

### State Management
- No Redux/Context for data — custom hooks per resource type
- Each hook: `{ items[], create(), update(), remove() }`
- 3D editor state centralized in `useEditorState` (mode, selection, drawing points, undo/redo)
- Theme via React Context (`useTheme` hook)
- Auth via React Context (`useAuth` hook)

### API Patterns
- All routes behind `requireAuth` middleware (except `/api/data` ingest)
- Response format: `{ ok: true, resource }` or `{ ok: false, error }`
- API client throws on non-2xx status
- Canvas export/import supports version 1 (legacy) and version 2 (with rooms + building elements)

## Database Tables
- `users` — authentication
- `canvases` — floor plan containers (name, width, height, floor_order, floor_height, wall_height, slab_thickness)
- `nodes` — sensor devices (device_id, name, x, y, canvas_id, room_id, coverage_radius, point_size)
- `readings` — sensor measurements (node_id, ts, battery, temp, humidity, pressure, eco2, tvoc, pm25)
- `walls` — wall segments and shapes (canvas_id, type, x1, y1, x2, y2, points JSON). Types: `line` (default, uses x1/y1/x2/y2), `polygon`, `polyline`, `arc`, `bezier` (use points JSON array)
- `canvas_elements` — shapes/text/icons (canvas_id, type, position, dimensions, colors, rotation)
- `rooms` — named polygonal regions (canvas_id, name, color, boundary JSON, area)
- `building_elements` — doors/windows/stairs/elevators (canvas_id, type, x, y, width, height, rotation, wall_id, properties JSON)
- `calibration_sessions` — calibration run metadata (session_id, status, duration_minutes, started_at, stopped_at)
- `calibrations` — per-node calibration offsets (node_id, session_id, sensor offsets, sample_count)
- `firmware_versions` — OTA firmware files (version, filename, filesize, notes, is_active)
- `firmware_node_targets` — per-node firmware targeting (firmware_id FK, device_id UNIQUE; CASCADE on firmware delete)

## Calibration System
- **Arduino Mode 11** (DIP both ON): Calibration mode — OLED ON, WiFi ON, sends every 5s with `"mode":"calibration"` in payload, no deep sleep
- **API**: `POST /api/calibration/start` and `POST /api/calibration/stop` manage sessions; stop computes grand average across all nodes and stores per-node offsets
- **Readings**: `GET /api/readings/latest` and `GET /api/readings` apply calibration offsets by default (disable with `?calibrated=false`)
- **Offset formula**: `offset = grand_average - node_average`; applied as `reading + offset`
- Nodes reference their active calibration via `nodes.calibration_id` FK

## OTA Firmware Update System
- **Tables**: `firmware_versions` (metadata + is_active) and `firmware_node_targets` (per-node targeting)
- **Storage**: `firmware/` directory for `.bin` files (gitignored)
- **Migrations**: `node migrations/003-firmware.js` (firmware_versions), `node migrations/004-firmware-targets.js` (firmware_node_targets)
- **API**: `/api/firmware` routes — upload, list, activate, delete (authenticated); `/api/firmware/check` and `/api/firmware/download/:filename` (unauthenticated, for ESP32)
- **Per-node targeting**: `PUT /:id/activate` accepts `{ mode: "all" }` (global) or `{ mode: "selected", device_ids: [...] }` (per-node)
- **OTA check**: `GET /api/firmware/check?device_id=xxx` — returns per-node target if set, else falls back to global `is_active=1`
- **Targets API**: `GET /api/firmware/targets` (list all), `DELETE /api/firmware/targets/:device_id` (clear one)
- **Frontend**: `/firmware` page with upload form, version table with activation modal (all nodes vs selected), and node firmware assignments table
- **Arduino NVS**: Config (device_id, wifi_ssid, wifi_pass, server_url, ota_base_url) stored in ESP32 NVS flash via `Preferences.h`; survives OTA updates
- **Arduino serial config** (Mode 00): `SET key=value` saves to NVS, `GET config` prints all, `RESET config` reverts to defaults
- **Arduino OTA check**: Sends `device_id` in query string: `GET /api/firmware/check?device_id=<cfg_device_id>`
- `FIRMWARE_VERSION` remains a `#define` (compiled into binary, identifies code version)

## Wall Types System
- **Types**: `line` (default), `polygon` (closed shape), `polyline` (open path), `arc` (3-point circular), `bezier` (smooth curve)
- **Storage**: Line walls use `x1/y1/x2/y2` columns; all other types use `points` JSON column (array of `{x,y}` objects)
- **Migration**: `node migrations/005-wall-types.js` — adds `type`, `points` columns; makes `x1/y1/x2/y2` nullable
- **3D Rendering**: Line walls use `BoxGeometry`; polygon/polyline/arc/bezier use `ExtrudeGeometry` with thick ribbon `THREE.Shape`
- **2D Rendering**: Line walls use `moveTo`/`lineTo`; polygon/polyline use multi-segment paths; arc uses `ctx.arc()`; bezier uses `ctx.bezierCurveTo()`
- **Drawing UX**: Line = 2-click chain; polyline/polygon/bezier = multi-click + Enter/double-click to finish; arc = 3-click auto-create
- **Editor sub-modes**: Wall tool has sub-type selector in both 2D and 3D toolbars (`wallSubMode` state)

## OTA Firmware Files
- **`Arduino/main.ino.ino`**: Initial flash firmware — contains hardcoded `DEFAULT_DEVICE_ID` for per-node identity setup
- **`Arduino/ota_firmware.ino`**: OTA update firmware — all defaults are empty strings; reads config exclusively from NVS
  - If NVS is unconfigured (no device_id/wifi/server_url), enters safe mode and prints serial instructions
  - Deploy mode (01/10) refuses to send data if unconfigured, goes to deep sleep
  - Calibration mode (11) falls back to local-only measurements if unconfigured
  - Compile this file for OTA binary uploads via the Firmware page
