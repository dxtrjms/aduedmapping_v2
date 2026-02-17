/*
 * OTA Firmware — Device-ID-independent
 *
 * This file is meant to be compiled and uploaded to ALL nodes via OTA.
 * It does NOT contain any device-specific defaults (no device_id, no WiFi
 * credentials). All config is read from NVS, which was set per-node during
 * initial serial configuration (Mode 00 → SET device_id=xxx, etc.).
 *
 * If a node has never been configured (NVS is empty), the firmware will
 * halt in Mode 00 and prompt for serial configuration. Deploy modes (01/10)
 * will refuse to send data without a valid device_id.
 *
 * Compile this file (with the same header files) and upload the .bin
 * via the web UI Firmware page. All nodes will receive the same binary
 * but keep their own identity from NVS.
 */

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <esp_sleep.h>
#include <Update.h>
#include <esp_ota_ops.h>
#include <math.h>
#include <Preferences.h>

#include "batt.h"
#include "bme.h"
#include "sgp.h"
#include "pm.h"
#include "display.h"
#include "modes.h"

/************** FIRMWARE VERSION **************/
// Bump this for each OTA release
#define FIRMWARE_VERSION "1.1.0"

/************** NO DEVICE-SPECIFIC DEFAULTS **************/
// Empty strings — forces NVS to be the source of truth.
// If NVS is empty, the node MUST be configured via serial first.
#define DEFAULT_DEVICE_ID    ""
#define DEFAULT_WIFI_SSID    ""
#define DEFAULT_WIFI_PASS    ""
#define DEFAULT_SERVER_URL   ""
#define DEFAULT_OTA_BASE_URL ""

// Runtime config (loaded from NVS at boot)
String cfg_device_id;
String cfg_wifi_ssid;
String cfg_wifi_pass;
String cfg_server_url;
String cfg_ota_base_url;
String cfg_fw_version;   // running firmware version (from NVS after OTA)

// Deployment interval: 15 minutes
#define SEND_INTERVAL_MS   900000ULL   // 15 min
//#define SEND_INTERVAL_MS   300000ULL   // 5 min
#define RELAY_SETTLE_MS      3000UL    // 3s before init and 3s before sleep
#define WARMUP_MS           30000UL    // optional sensor warmup window
#define AVG_WINDOW_MS        5000UL    // 5s averaging window
#define AVG_SAMPLE_MS         500UL    // sample every 0.5s -> ~10 samples

// Calibration mode interval
#define CALIBRATION_SEND_MS   5000UL   // send every 5s in calibration mode

// Pins
#define I2C_SDA        21
#define I2C_SCL        22
#define PM_RX_PIN      16
#define PM_TX_PIN      17
#define BATT_ADC_PIN   35

// DIP mode pins (EXTERNAL PULL-DOWN resistors)
#define MODE_PIN0      14   // bit0 (LSB)
#define MODE_PIN1      27   // bit1 (MSB)

// Relay for sensor power
#define RELAY_PIN      26
#define RELAY_ACTIVE_HIGH true

// Mode 00 local test interval
#define TEST_INTERVAL_MS 1000UL
/*****************************************/

// -------- NVS config helpers --------
Preferences preferences;

void loadConfigFromNVS() {
  preferences.begin("config", true); // read-only
  cfg_device_id    = preferences.getString("device_id",    DEFAULT_DEVICE_ID);
  cfg_wifi_ssid    = preferences.getString("wifi_ssid",    DEFAULT_WIFI_SSID);
  cfg_wifi_pass    = preferences.getString("wifi_pass",    DEFAULT_WIFI_PASS);
  cfg_server_url   = preferences.getString("server_url",   DEFAULT_SERVER_URL);
  cfg_ota_base_url = preferences.getString("ota_base_url", DEFAULT_OTA_BASE_URL);
  cfg_fw_version   = preferences.getString("fw_version",   FIRMWARE_VERSION);
  preferences.end();

  Serial.println("[NVS] Config loaded:");
  Serial.println("  device_id:    " + (cfg_device_id.length() > 0 ? cfg_device_id : "(NOT SET)"));
  Serial.println("  wifi_ssid:    " + (cfg_wifi_ssid.length() > 0 ? cfg_wifi_ssid : "(NOT SET)"));
  Serial.println("  wifi_pass:    " + (cfg_wifi_pass.length() > 0 ? "****" : "(NOT SET)"));
  Serial.println("  server_url:   " + (cfg_server_url.length() > 0 ? cfg_server_url : "(NOT SET)"));
  Serial.println("  ota_base_url: " + (cfg_ota_base_url.length() > 0 ? cfg_ota_base_url : "(NOT SET)"));
  Serial.println("  fw_version:   " + cfg_fw_version);
}

/**
 * Returns true if the node has been properly configured (has device_id and WiFi).
 */
bool isConfigured() {
  return cfg_device_id.length() > 0
      && cfg_wifi_ssid.length() > 0
      && cfg_server_url.length() > 0;
}

void saveConfigToNVS() {
  preferences.begin("config", false); // read-write
  preferences.putString("device_id",    cfg_device_id);
  preferences.putString("wifi_ssid",    cfg_wifi_ssid);
  preferences.putString("wifi_pass",    cfg_wifi_pass);
  preferences.putString("server_url",   cfg_server_url);
  preferences.putString("ota_base_url", cfg_ota_base_url);
  preferences.putString("fw_version",   cfg_fw_version);
  preferences.end();
  Serial.println("[NVS] Config saved.");
}

void saveFwVersionToNVS(const String& version) {
  preferences.begin("config", false);
  preferences.putString("fw_version", version);
  preferences.end();
  cfg_fw_version = version;
  Serial.println("[NVS] Firmware version saved: " + version);
}

// -------- Serial config (Mode 00) --------
void processSerialConfig() {
  if (!Serial.available()) return;

  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.length() == 0) return;

  if (line.startsWith("SET ")) {
    String kv = line.substring(4);
    int eq = kv.indexOf('=');
    if (eq < 0) {
      Serial.println("[CFG] Invalid SET format. Use: SET key=value");
      return;
    }
    String key = kv.substring(0, eq);
    String val = kv.substring(eq + 1);
    key.trim();
    val.trim();

    if (key == "device_id")         cfg_device_id = val;
    else if (key == "wifi_ssid")    cfg_wifi_ssid = val;
    else if (key == "wifi_pass")    cfg_wifi_pass = val;
    else if (key == "server_url")   cfg_server_url = val;
    else if (key == "ota_base_url") cfg_ota_base_url = val;
    else {
      Serial.println("[CFG] Unknown key: " + key);
      return;
    }

    saveConfigToNVS();
    Serial.println("[CFG] " + key + " = " + val);

  } else if (line == "GET config") {
    Serial.println("[CFG] Current config:");
    Serial.println("  device_id    = " + cfg_device_id);
    Serial.println("  wifi_ssid    = " + cfg_wifi_ssid);
    Serial.println("  wifi_pass    = " + cfg_wifi_pass);
    Serial.println("  server_url   = " + cfg_server_url);
    Serial.println("  ota_base_url = " + cfg_ota_base_url);
    Serial.println("  firmware_ver = " + cfg_fw_version);

  } else if (line == "RESET config") {
    cfg_device_id    = DEFAULT_DEVICE_ID;
    cfg_wifi_ssid    = DEFAULT_WIFI_SSID;
    cfg_wifi_pass    = DEFAULT_WIFI_PASS;
    cfg_server_url   = DEFAULT_SERVER_URL;
    cfg_ota_base_url = DEFAULT_OTA_BASE_URL;
    saveConfigToNVS();
    Serial.println("[CFG] Config reset to defaults (all cleared).");

  } else {
    Serial.println("[CFG] Unknown command. Use: SET key=value | GET config | RESET config");
  }
}


RunMode g_mode = MODE_00_TEST_LOCAL_NO_WIFI_NO_SEND_NO_SLEEP;

// runtime flags
bool g_oled_enabled  = true;
bool g_send_enabled  = false;
bool g_sleep_enabled = false;

// sensor init health flags
bool bme_ok = false;
bool sgp_ok = false;
bool pm_ok  = false;

// cached final readings (after averaging)
float    g_batt_v     = 0.0f;
int      g_batt_pct   = 0;

float    g_temp_c     = NAN;
float    g_hum_pct    = NAN;
float    g_press_hpa  = NAN;

uint16_t g_eco2_ppm   = 0;
uint16_t g_tvoc_ppb   = 0;

float    g_pm25_ugm3  = -1.0f;


// ---------- Relay helpers ----------
static inline void relay_on() {
  digitalWrite(RELAY_PIN, RELAY_ACTIVE_HIGH ? HIGH : LOW);
}
static inline void relay_off() {
  digitalWrite(RELAY_PIN, RELAY_ACTIVE_HIGH ? LOW : HIGH);
}

void relay_init() {
  pinMode(RELAY_PIN, OUTPUT);
  relay_off();
}


// ---------- WiFi helpers ----------
bool wifi_is_ok() {
  return (WiFi.status() == WL_CONNECTED);
}

void connectWifiBlocking() {
  if (wifi_is_ok()) return;

  if (cfg_wifi_ssid.length() == 0) {
    Serial.println("[WiFi] No SSID configured! Use Mode 00 serial to SET wifi_ssid=...");
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(cfg_wifi_ssid.c_str(), cfg_wifi_pass.c_str());

  Serial.print("[WiFi] Connecting to " + cfg_wifi_ssid);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    if (millis() - t0 > 30000) {
      Serial.println("\n[WiFi] Connect timeout");
      return;
    }
  }
  Serial.println(" connected!");
  Serial.print("[WiFi] IP: ");
  Serial.println(WiFi.localIP());
}

void forceWifiOff() {
  WiFi.disconnect(true, true);
  WiFi.mode(WIFI_OFF);
  delay(50);
}

void shutdownWifiRadio() {
  if (wifi_is_ok()) {
    WiFi.disconnect(true, true);
  }
  WiFi.mode(WIFI_OFF);
}


// ---------- OTA firmware update ----------
void checkForOTA() {
  if (!wifi_is_ok()) return;
  if (cfg_ota_base_url.length() == 0 || cfg_device_id.length() == 0) {
    Serial.println("[OTA] Skipping — ota_base_url or device_id not configured.");
    return;
  }

  Serial.println("[OTA] Checking for firmware update...");

  String otaCheckUrl = cfg_ota_base_url + "/api/firmware/check?device_id=" + cfg_device_id;

  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(10000);
  http.begin(otaCheckUrl);
  int code = http.GET();

  if (code != 200) {
    Serial.printf("[OTA] Check failed, HTTP %d\n", code);
    http.end();
    return;
  }

  String body = http.getString();
  http.end();

  int vIdx = body.indexOf("\"version\":");
  if (vIdx < 0) { Serial.println("[OTA] No version field"); return; }

  if (body.indexOf("\"version\":null") >= 0) {
    Serial.println("[OTA] No active firmware on server.");
    return;
  }

  int vStart = body.indexOf("\"", vIdx + 10) + 1;
  int vEnd = body.indexOf("\"", vStart);
  if (vStart <= 0 || vEnd <= vStart) { Serial.println("[OTA] Parse error (version)"); return; }
  String serverVersion = body.substring(vStart, vEnd);

  Serial.printf("[OTA] Current: %s, Server: %s\n", cfg_fw_version.c_str(), serverVersion.c_str());

  if (serverVersion == cfg_fw_version) {
    Serial.println("[OTA] Already up to date.");
    return;
  }

  int uIdx = body.indexOf("\"url\":");
  if (uIdx < 0) { Serial.println("[OTA] No url field"); return; }
  int uStart = body.indexOf("\"", uIdx + 6) + 1;
  int uEnd = body.indexOf("\"", uStart);
  if (uStart <= 0 || uEnd <= uStart) { Serial.println("[OTA] Parse error (url)"); return; }
  String firmwareUrl = body.substring(uStart, uEnd);

  Serial.printf("[OTA] Downloading: %s\n", firmwareUrl.c_str());
  Serial.printf("[OTA] New version %s available, updating...\n", serverVersion.c_str());

  if (g_oled_enabled) {
    display_showOTA("Downloading...", 0);
  }

  HTTPClient httpDl;
  httpDl.setConnectTimeout(10000);
  httpDl.setTimeout(120000);
  httpDl.begin(firmwareUrl);
  int dlCode = httpDl.GET();

  if (dlCode != 200) {
    Serial.printf("[OTA] Download failed, HTTP %d\n", dlCode);
    httpDl.end();
    if (g_oled_enabled) display_showOTA("Download FAIL", -1);
    delay(2000);
    return;
  }

  int contentLength = httpDl.getSize();
  bool knownSize = (contentLength > 0);

  if (knownSize) {
    Serial.printf("[OTA] Firmware size: %d bytes\n", contentLength);
  } else {
    Serial.println("[OTA] Content-Length unknown, using UPDATE_SIZE_UNKNOWN");
  }

  if (!Update.begin(knownSize ? contentLength : UPDATE_SIZE_UNKNOWN)) {
    Serial.printf("[OTA] Update.begin() failed: %s\n", Update.errorString());
    httpDl.end();
    if (g_oled_enabled) display_showOTA("No space!", -1);
    delay(2000);
    return;
  }

  WiFiClient* stream = httpDl.getStreamPtr();
  uint8_t buf[1024];
  size_t written = 0;
  int lastPct = -1;

  while (true) {
    if (knownSize && written >= (size_t)contentLength) break;
    if (!knownSize && !stream->connected() && stream->available() == 0) break;

    size_t available = stream->available();
    if (available == 0) {
      uint32_t waitStart = millis();
      while (stream->available() == 0 && stream->connected()) {
        delay(10);
        if (millis() - waitStart > 30000) {
          Serial.println("[OTA] Stream timeout waiting for data");
          Update.abort();
          httpDl.end();
          if (g_oled_enabled) display_showOTA("Timeout!", -1);
          delay(2000);
          return;
        }
      }
      if (!stream->connected() && stream->available() == 0) break;
      available = stream->available();
    }

    size_t toRead = (available > sizeof(buf)) ? sizeof(buf) : available;
    size_t bytesRead = stream->readBytes(buf, toRead);
    if (bytesRead == 0) break;

    size_t bytesWritten = Update.write(buf, bytesRead);
    if (bytesWritten != bytesRead) {
      Serial.printf("[OTA] Write mismatch: read %d, wrote %d\n", bytesRead, bytesWritten);
      Update.abort();
      httpDl.end();
      if (g_oled_enabled) display_showOTA("Write FAIL", -1);
      delay(2000);
      return;
    }

    written += bytesWritten;

    if (knownSize) {
      int pct = (int)((written * 100) / contentLength);
      if (pct != lastPct) {
        lastPct = pct;
        Serial.printf("[OTA] Progress: %d%% (%d / %d)\n", pct, written, contentLength);
        if (g_oled_enabled) display_showOTA("Updating...", pct);
      }
    } else {
      Serial.printf("[OTA] Downloaded: %d bytes\n", written);
      if (g_oled_enabled) display_showOTA("Updating...", -1);
    }
  }

  Serial.printf("[OTA] Total written: %d bytes\n", written);

  if (!Update.end()) {
    Serial.printf("[OTA] Update failed: %s\n", Update.errorString());
    httpDl.end();
    if (g_oled_enabled) display_showOTA("Flash FAIL", -1);
    delay(2000);
    return;
  }

  httpDl.end();

  if (Update.isFinished()) {
    Serial.println("[OTA] Update successful!");
    saveFwVersionToNVS(serverVersion);
    Serial.println("[OTA] Rebooting...");
    if (g_oled_enabled) display_showOTA("Done! Reboot", 100);
    delay(1000);
    ESP.restart();
  } else {
    Serial.println("[OTA] Update not finished");
    if (g_oled_enabled) display_showOTA("Incomplete", -1);
    delay(2000);
  }
}


// ---------- DIP read (external pulldown) ----------
RunMode readModeFromDip() {
  pinMode(MODE_PIN0, INPUT);
  pinMode(MODE_PIN1, INPUT);
  delay(5);

  int b0 = (digitalRead(MODE_PIN0) == HIGH) ? 1 : 0;
  int b1 = (digitalRead(MODE_PIN1) == HIGH) ? 1 : 0;

  uint8_t modeBits = (uint8_t)((b1 << 1) | b0);

  Serial.print("[DIP] b1=");
  Serial.print(b1);
  Serial.print(" b0=");
  Serial.print(b0);
  Serial.print(" -> mode=");
  Serial.println(modeBits);

  return (RunMode)modeBits;
}

const char* modeToString(RunMode m) {
  switch (m) {
    case MODE_00_TEST_LOCAL_NO_WIFI_NO_SEND_NO_SLEEP: return "00 TEST: local only, no WiFi, no send, no sleep";
    case MODE_01_DEPLOY_OLED_ON_SLEEP_SEND_DB:        return "01 DEPLOY: OLED ON, send, deep sleep";
    case MODE_10_DEPLOY_OLED_OFF_SLEEP_SEND_DB:       return "10 DEPLOY: OLED OFF, send, deep sleep";
    case MODE_11_CALIBRATION:                         return "11 CALIBRATION: OLED ON, send, no sleep";
    default: return "UNKNOWN";
  }
}

void applyModeFlags(RunMode m) {
  g_mode = m;

  switch (m) {
    case MODE_00_TEST_LOCAL_NO_WIFI_NO_SEND_NO_SLEEP:
      g_oled_enabled  = true;
      g_send_enabled  = false;
      g_sleep_enabled = false;
      break;

    case MODE_01_DEPLOY_OLED_ON_SLEEP_SEND_DB:
      g_oled_enabled  = true;
      g_send_enabled  = true;
      g_sleep_enabled = true;
      break;

    case MODE_10_DEPLOY_OLED_OFF_SLEEP_SEND_DB:
      g_oled_enabled  = false;
      g_send_enabled  = true;
      g_sleep_enabled = true;
      break;

    case MODE_11_CALIBRATION:
      g_oled_enabled  = true;
      g_send_enabled  = true;
      g_sleep_enabled = false;
      break;
  }
}


// ---------- OLED (runtime guard) ----------
void oledInitIfEnabled() {
  if (!g_oled_enabled) return;

  if (display_init()) Serial.println("[OLED] init OK");
  else Serial.println("[OLED] init FAILED (oled enabled)");
}

void oledUpdateIfEnabled() {
  if (!g_oled_enabled) return;

  display_update(
    g_batt_pct, g_batt_v,
    g_temp_c, g_hum_pct, g_press_hpa,
    g_eco2_ppm, g_tvoc_ppb,
    g_pm25_ugm3,
    wifi_is_ok()
  );
}


// ---------- Sensor init / deinit wrappers ----------
void sensors_power_on_and_init() {
  Serial.println("[PWR] Relay ON -> powering sensors...");
  relay_on();
  delay(RELAY_SETTLE_MS);

  Wire.begin(I2C_SDA, I2C_SCL);

  batt_init(BATT_ADC_PIN, 68000.0f, 15000.0f, 6.60f, 8.40f);

  bme_ok = bme_init();
  Serial.println(bme_ok ? "[BME280] init OK" : "[BME280] init FAILED / not present");

  sgp_ok = sgp_init();
  Serial.println(sgp_ok ? "[SGP30] init OK" : "[SGP30] init FAILED / not present");

  pm_ok = pm_init(Serial2, PM_RX_PIN, PM_TX_PIN);
  Serial.println(pm_ok ? "[PM2.5] init OK" : "[PM2.5] init FAILED / not present");

  oledInitIfEnabled();
}

void sensors_power_off() {
  Serial.println("[PWR] Preparing to cut sensor power...");
  Serial.println("[PWR] Relay OFF -> sensors unpowered");
  relay_off();
  delay(RELAY_SETTLE_MS);
}


// ---------- Read sensors ONCE ----------
void readSensorsOnce() {
  g_batt_v   = batt_read_voltage();
  g_batt_pct = batt_percent(g_batt_v);

  if (bme_ok) {
    float T, RH, P;
    if (bme_read(T, RH, P)) {
      g_temp_c     = T;
      g_hum_pct    = RH;
      g_press_hpa  = P;
    } else {
      g_temp_c = NAN; g_hum_pct = NAN; g_press_hpa = NAN;
    }
  } else {
    g_temp_c = NAN; g_hum_pct = NAN; g_press_hpa = NAN;
  }

  if (sgp_ok) {
    uint16_t eco2, tvoc;
    if (sgp_read(eco2, tvoc, g_temp_c, g_hum_pct)) {
      g_eco2_ppm = eco2;
      g_tvoc_ppb = tvoc;
    } else {
      g_eco2_ppm = 0; g_tvoc_ppb = 0;
    }
  } else {
    g_eco2_ppm = 0; g_tvoc_ppb = 0;
  }

  if (pm_ok) {
    float pm25_val;
    if (pm_read(pm25_val)) g_pm25_ugm3 = pm25_val;
    else g_pm25_ugm3 = -1.0f;
  } else {
    g_pm25_ugm3 = -1.0f;
  }
}


// ---------- Averaging over 5 seconds ----------
struct AvgAcc {
  double batt_v_sum = 0; int batt_n = 0;
  double temp_sum = 0; int temp_n = 0;
  double hum_sum  = 0; int hum_n  = 0;
  double pres_sum = 0; int pres_n = 0;

  double pm25_sum = 0; int pm25_n = 0;

  uint32_t eco2_sum = 0; int eco2_n = 0;
  uint32_t tvoc_sum = 0; int tvoc_n = 0;
};

static inline bool valid_num(float x) { return !isnan(x); }

void readSensorsAveraged_5s() {
  AvgAcc acc;

  uint32_t t0 = millis();
  while (millis() - t0 < AVG_WINDOW_MS) {
    readSensorsOnce();

    acc.batt_v_sum += g_batt_v; acc.batt_n++;

    if (valid_num(g_temp_c))   { acc.temp_sum += g_temp_c; acc.temp_n++; }
    if (valid_num(g_hum_pct))  { acc.hum_sum  += g_hum_pct; acc.hum_n++; }
    if (valid_num(g_press_hpa)){ acc.pres_sum += g_press_hpa; acc.pres_n++; }

    if (g_pm25_ugm3 >= 0.0f)   { acc.pm25_sum += g_pm25_ugm3; acc.pm25_n++; }

    if (g_eco2_ppm > 0)        { acc.eco2_sum += g_eco2_ppm; acc.eco2_n++; }
    if (g_tvoc_ppb > 0)        { acc.tvoc_sum += g_tvoc_ppb; acc.tvoc_n++; }

    oledUpdateIfEnabled();
    delay(AVG_SAMPLE_MS);
  }

  if (acc.batt_n > 0) g_batt_v = (float)(acc.batt_v_sum / acc.batt_n);
  g_batt_pct = batt_percent(g_batt_v);

  g_temp_c    = (acc.temp_n > 0) ? (float)(acc.temp_sum / acc.temp_n) : NAN;
  g_hum_pct   = (acc.hum_n  > 0) ? (float)(acc.hum_sum  / acc.hum_n)  : NAN;
  g_press_hpa = (acc.pres_n > 0) ? (float)(acc.pres_sum / acc.pres_n) : NAN;

  g_pm25_ugm3 = (acc.pm25_n > 0) ? (float)(acc.pm25_sum / acc.pm25_n) : -1.0f;

  g_eco2_ppm  = (acc.eco2_n > 0) ? (uint16_t)(acc.eco2_sum / acc.eco2_n) : 0;
  g_tvoc_ppb  = (acc.tvoc_n > 0) ? (uint16_t)(acc.tvoc_sum / acc.tvoc_n) : 0;
}


// ---------- JSON ----------
String buildPayloadJSON() {
  String json = "{";

  json += "\"device_id\":\"" + cfg_device_id + "\",";
  json += "\"battery_pct\":" + String(g_batt_pct) + ",";
  json += "\"battery_v\":"   + String(g_batt_v, 2) + ",";

  if (!isnan(g_temp_c))    json += "\"temperature_c\":" + String(g_temp_c, 2) + ","; else json += "\"temperature_c\":null,";
  if (!isnan(g_hum_pct))   json += "\"humidity_pct\":"  + String(g_hum_pct, 2) + ","; else json += "\"humidity_pct\":null,";
  if (!isnan(g_press_hpa)) json += "\"pressure_hpa\":"  + String(g_press_hpa, 2) + ","; else json += "\"pressure_hpa\":null,";

  json += "\"eco2_ppm\":" + String(g_eco2_ppm) + ",";
  json += "\"tvoc_ppb\":" + String(g_tvoc_ppb) + ",";

  if (g_pm25_ugm3 >= 0.0f) json += "\"pm25_ugm3\":" + String(g_pm25_ugm3, 2) + ",";
  else                    json += "\"pm25_ugm3\":null,";

  json += "\"firmware_version\":\"" + cfg_fw_version + "\",";

  if (g_mode == MODE_11_CALIBRATION)
    json += "\"mode\":\"calibration\"";
  else
    json += "\"mode\":\"normal\"";

  json += "}";
  return json;
}


// ---------- HTTP send ----------
bool trySendOnce(const String& payload) {
  if (!wifi_is_ok()) return false;

  HTTPClient http;
  http.begin(cfg_server_url);
  http.addHeader("Content-Type", "application/json");

  Serial.println("[HTTP] Sending payload:");
  Serial.println(payload);

  int code = http.POST(payload);

  Serial.print("[HTTP] Response code: ");
  Serial.println(code);

  String resp = http.getString();
  Serial.print("[HTTP] Response body: ");
  Serial.println(resp);

  http.end();

  return (code == 200);
}

void sendUntilAck() {
  String payload = buildPayloadJSON();

  while (true) {
    bool ok = trySendOnce(payload);
    oledUpdateIfEnabled();

    if (ok) {
      Serial.println("[NET] Server ACKed (200).");
      break;
    }

    Serial.println("[NET] No ACK yet, retrying...");
    delay(3000);

    if (!wifi_is_ok()) connectWifiBlocking();
  }
}


// ---------- Deep sleep ----------
void deepSleepNow() {
  Serial.println("[POWER] Deep sleep start");

  sensors_power_off();
  shutdownWifiRadio();

  uint64_t us = SEND_INTERVAL_MS * 1000ULL;
  esp_sleep_enable_timer_wakeup(us);
  esp_deep_sleep_start();
}


// ---------- MODE 00: local loop (relay-powered sensors) ----------
void runMode00_LocalLoop() {
  Serial.println("[MODE00] Local test: relay-powered sensors, NO WiFi, NO send, NO sleep.");

  if (!isConfigured()) {
    Serial.println("============================================");
    Serial.println("  NODE NOT CONFIGURED!");
    Serial.println("  Use serial commands to set up this node:");
    Serial.println("    SET device_id=device-node-XXX");
    Serial.println("    SET wifi_ssid=YourNetwork");
    Serial.println("    SET wifi_pass=YourPassword");
    Serial.println("    SET server_url=http://192.168.X.X/api/data");
    Serial.println("    SET ota_base_url=http://192.168.X.X");
    Serial.println("  Type 'GET config' to verify.");
    Serial.println("============================================");
  }

  forceWifiOff();

  sensors_power_on_and_init();

  while (true) {
    processSerialConfig();
    readSensorsOnce();
    oledUpdateIfEnabled();
    Serial.println(buildPayloadJSON());
    delay(TEST_INTERVAL_MS);
  }
}


// ---------- MODE 11: Calibration loop ----------
void runMode11_CalibrationLoop() {
  Serial.println("[MODE11] Calibration: OLED ON, WiFi ON, send every 5s, NO sleep.");

  if (!isConfigured()) {
    Serial.println("[ERROR] Node not configured! Switch to Mode 00 and configure via serial first.");
    // Still power on sensors and show readings locally, but don't try to send
    sensors_power_on_and_init();
    while (true) {
      processSerialConfig();
      readSensorsOnce();
      oledUpdateIfEnabled();
      delay(1000);
    }
  }

  sensors_power_on_and_init();

  Serial.println("[WARMUP] Stabilizing sensors...");
  unsigned long t0 = millis();
  while (millis() - t0 < WARMUP_MS) {
    readSensorsOnce();
    oledUpdateIfEnabled();
    delay(1000);
  }

  connectWifiBlocking();
  checkForOTA();

  while (true) {
    readSensorsAveraged_5s();
    oledUpdateIfEnabled();

    if (!wifi_is_ok()) connectWifiBlocking();

    if (wifi_is_ok()) {
      String payload = buildPayloadJSON();
      Serial.println("[CAL] Sending calibration data:");
      Serial.println(payload);
      trySendOnce(payload);
    }

    if (CALIBRATION_SEND_MS > AVG_WINDOW_MS) {
      delay(CALIBRATION_SEND_MS - AVG_WINDOW_MS);
    }
  }
}


// ---------- Deploy duty-cycle ----------
void runDeployCycleOnce() {
  if (!isConfigured()) {
    Serial.println("[ERROR] Node not configured! Cannot deploy. Sleeping...");
    // Sleep and try again next cycle (user may configure via Mode 00 later)
    deepSleepNow();
    return;
  }

  sensors_power_on_and_init();

  Serial.println("[WARMUP] Stabilizing sensors...");
  unsigned long t0 = millis();
  while (millis() - t0 < WARMUP_MS) {
    readSensorsOnce();
    oledUpdateIfEnabled();
    delay(5000);
  }

  Serial.println("[AVG] Collecting 5s averaged data...");
  readSensorsAveraged_5s();
  oledUpdateIfEnabled();

  Serial.println("[PAYLOAD]");
  Serial.println(buildPayloadJSON());

  if (g_send_enabled) {
    Serial.println("[NET] Connecting WiFi...");
    connectWifiBlocking();

    if (wifi_is_ok()) {
      checkForOTA();

      Serial.println("[SEND] Sending averaged payload (retry until 200)...");
      sendUntilAck();
      Serial.println("[DONE] ACK received.");
    } else {
      Serial.println("[NET] WiFi failed; skip send this cycle.");
    }
  } else {
    Serial.println("[SEND] Disabled by mode. Not sending.");
    forceWifiOff();
  }

  if (g_sleep_enabled) {
    Serial.println("[DONE] Sleeping now (sensors will power off first)...");
    delay(200);
    deepSleepNow();
  } else {
    Serial.println("[DONE] Sleep disabled (should not happen in deploy modes).");
  }
}


// ---------- setup ----------
void setup() {
  Serial.begin(115200);
  delay(200);

  // Confirm OTA partition is valid — prevents bootloader rollback after deep sleep
  esp_ota_mark_app_valid_cancel_rollback();

  // Load config from NVS before anything else
  loadConfigFromNVS();

  // Relay init first
  relay_init();

  // Read DIP mode early
  RunMode m = readModeFromDip();
  applyModeFlags(m);

  Serial.print("[MODE] ");
  Serial.println(modeToString(m));
  Serial.print("[DEVICE] ");
  Serial.println(cfg_device_id.length() > 0 ? cfg_device_id : "(NOT CONFIGURED)");

  Serial.print("[FLAGS] oled=");
  Serial.print(g_oled_enabled);
  Serial.print(" send=");
  Serial.print(g_send_enabled);
  Serial.print(" sleep=");
  Serial.println(g_sleep_enabled);

  // Run by mode
  if (g_mode == MODE_00_TEST_LOCAL_NO_WIFI_NO_SEND_NO_SLEEP) {
    runMode00_LocalLoop();           // never returns
  } else if (g_mode == MODE_11_CALIBRATION) {
    runMode11_CalibrationLoop();     // never returns
  } else {
    runDeployCycleOnce();            // deep sleep in deploy modes
  }
}

void loop() {
  deepSleepNow();
}
