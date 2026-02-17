# ADU Ed Mapping v2

Environmental data monitoring and digital twin system for Adamson University Engineering Department. ESP32 sensor nodes collect real-time environmental data (temperature, humidity, pressure, eCO2, TVOC, PM2.5), which is visualized as heatmaps on interactive 2D and 3D floor plan editors.

## Features

- **2D Floor Plan Editor** — Draw walls (line, polygon, polyline, arc, bezier), define rooms, place sensor nodes, doors, windows, stairs, and elevators on a raw HTML5 Canvas
- **3D Digital Twin** — Full 3D building visualization built with React Three Fiber. Stacked floors with configurable height/spacing, shadow & lighting controls, orbit/pan/zoom camera
- **Real-time Heatmaps** — IDW-interpolated heatmaps for any sensor type, rendered as overlays in both 2D and 3D views with color legends and 3D pillars
- **ESP32 Sensor Nodes** — Arduino firmware for ESP32 with BME680 + SCD40 + PMS5003 sensors. Supports deploy mode (deep sleep cycles) and calibration mode (continuous 5s readings)
- **OTA Firmware Updates** — Upload firmware binaries via the web UI, activate globally or per-node. ESP32 checks for updates on each wake cycle
- **Sensor Calibration** — Run calibration sessions to compute per-node offsets using grand-average normalization across all nodes
- **Multi-floor Support** — Create, reorder, copy, and manage multiple floor canvases. Export/import floor plans as JSON
- **Dark Mode** — Full dark mode support across all pages

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Express 5 (Node.js, CommonJS) |
| Database | MariaDB |
| Frontend | React 19 SPA (Vite + Tailwind v4) |
| 3D Rendering | React Three Fiber + Drei |
| Firmware | Arduino (ESP32) |
| Process Manager | PM2 |
| Reverse Proxy | nginx |

## Quick Start

### Prerequisites
- Node.js 18+
- MariaDB 10.5+
- PM2 (optional, for production)
- nginx (optional, for reverse proxy)

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/dxtrjms/aduedmapping_v2.git
   cd aduedmapping_v2
   ```

2. **Install dependencies**
   ```bash
   npm install
   cd client && npm install && cd ..
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database credentials and secrets
   ```

4. **Create the database**
   ```bash
   mysql -u root -p < schema.sql
   ```

5. **Run migrations**
   ```bash
   node migrations/001-3d-editor.js
   node migrations/002-calibration.js
   node migrations/003-firmware.js
   node migrations/004-firmware-targets.js
   node migrations/005-wall-types.js
   ```

6. **Build the frontend**
   ```bash
   npm run build
   ```

7. **Start the server**
   ```bash
   node server.js
   # Or with PM2:
   pm2 start server.js --name aduedmapping
   ```

8. **Access the app** at `http://localhost:3000`

### Development

```bash
# Start backend
node server.js

# Start frontend dev server (in another terminal)
cd client && npm run dev
# Frontend dev server runs on port 5173, proxies /api to localhost:3000
```

## Project Structure

```
server.js                  # Express app entry point
db.js                      # MariaDB connection pool
schema.sql                 # Database schema (fresh install)
migrations/                # Incremental database migrations
routes/                    # Express API routes
  auth.js                  # Login/logout/session
  nodes.js                 # Sensor node CRUD
  walls.js                 # Wall CRUD (line, polygon, polyline, arc, bezier)
  canvases.js              # Floor canvas CRUD + export/import
  rooms.js                 # Room CRUD + area computation
  building-elements.js     # Door/window/stairs/elevator CRUD
  readings.js              # Sensor readings (latest + historical)
  ingest.js                # ESP32 data ingestion endpoint
  calibration.js           # Calibration session management
  firmware.js              # OTA firmware management
middleware/
  requireAuth.js           # Authentication guard
client/src/                # React frontend
  pages/                   # Page components
  components/
    digital-twin/          # 2D canvas editor components
    digital-twin-3d/       # 3D editor components (React Three Fiber)
  hooks/                   # Custom React hooks (CRUD, auth, theme)
  utils/                   # Heatmap interpolation, icons
Arduino/
  main.ino.ino             # ESP32 firmware (initial flash, with default device ID)
  ota_firmware.ino          # ESP32 firmware (OTA updates, reads config from NVS)
```

## ESP32 Sensor Nodes

### DIP Switch Modes
| SW1 | SW2 | Mode | Behavior |
|-----|-----|------|----------|
| OFF | OFF | Config (00) | Serial configuration via `SET key=value` commands |
| OFF | ON  | Deploy (01) | Normal operation with deep sleep cycles |
| ON  | OFF | Deploy (10) | Same as 01 |
| ON  | ON  | Calibration (11) | Continuous readings every 5s, no deep sleep |

### OTA Updates
1. Compile `Arduino/ota_firmware.ino` for your ESP32 board
2. Upload the `.bin` file via the Firmware page in the web UI
3. Activate the firmware globally or target specific nodes
4. Nodes check for updates on each wake cycle and auto-update

### Serial Configuration (Mode 00)
```
SET device_id=NODE_001
SET wifi_ssid=YourNetwork
SET wifi_pass=YourPassword
SET server_url=http://your-server/api/data
SET ota_base_url=http://your-server
GET config
RESET config
```

## API Endpoints

All endpoints require authentication except data ingestion and firmware check/download.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/nodes` | List sensor nodes |
| POST | `/api/data` | Ingest sensor data (from ESP32) |
| GET | `/api/readings/latest` | Latest readings (with calibration offsets) |
| GET | `/api/readings` | Historical readings |
| CRUD | `/api/canvases/:id/walls` | Wall management |
| CRUD | `/api/canvases/:id/rooms` | Room management |
| CRUD | `/api/canvases/:id/elements` | Building element management |
| GET | `/api/canvases/:id/export` | Export floor plan as JSON |
| POST | `/api/canvases/:id/import` | Import floor plan from JSON |
| POST | `/api/calibration/start` | Start calibration session |
| POST | `/api/calibration/stop` | Stop and compute offsets |
| GET | `/api/firmware/check` | Check for firmware update (ESP32) |
| POST | `/api/firmware` | Upload firmware binary |

## License

This project is developed for Adamson University Engineering Department.
