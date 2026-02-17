#ifndef DISPLAY_H
#define DISPLAY_H

#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Wire.h>

// ==== OLED CONFIG ====
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_ADDR 0x3C

static Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

/**
 * Call once in setup() after Wire.begin()
 */
bool display_init() {
    if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) {
        return false;
    }
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(0,0);
    display.println("Env Monitor Boot...");
    display.display();
    return true;
}

/**
 * Update OLED
 *
 * Layout:
 * Row0: Bat: 82% (7.91V)
 * Row1: T:29.4C RH:56.7%
 * Row2: P:1008.2hPa
 * Row3: eCO2:612ppm
 * Row4: TVOC:43ppb
 * Row5: PM2.5:12.5ug/m3
 * Row6: WiFi:OK  (or WiFi:--)
 *
 * NOTE: Row6 is new ✅
 */
void display_update(
    int   batt_pct,
    float batt_v,
    float temp_c,
    float hum_pct,
    float press_hpa,
    uint16_t eco2_ppm,
    uint16_t tvoc_ppb,
    float pm25_ugm3,
    bool wifi_ok // 🔁 NEW ARG
) {
    display.clearDisplay();
    display.setTextSize(1); // uniform text size
    display.setTextColor(SSD1306_WHITE);

    int16_t y = 0;
    const int16_t dy = 9;   // 🔁 slightly tighter (9px per row) to squeeze 7 rows

    // Row 0: Battery
    display.setCursor(0, y);
    display.print("Bat: ");
    display.print(batt_pct);
    display.print("% (");
    display.print(batt_v, 2);
    display.print("V)");
    y += dy;

    // Row 1: Temp/Hum
    display.setCursor(0, y);
    display.print("T:");
    if (!isnan(temp_c)) {
        display.print(temp_c, 1);
        display.print("C ");
    } else {
        display.print("-- ");
    }
    display.print("RH:");
    if (!isnan(hum_pct)) {
        display.print(hum_pct, 1);
        display.print("%");
    } else {
        display.print("--");
    }
    y += dy;

    // Row 2: Pressure
    display.setCursor(0, y);
    display.print("P:");
    if (!isnan(press_hpa)) {
        display.print(press_hpa, 1);
        display.print("hPa");
    } else {
        display.print("--");
    }
    y += dy;

    // Row 3: eCO2
    display.setCursor(0, y);
    display.print("eCO2:");
    display.print(eco2_ppm);
    display.print("ppm");
    y += dy;

    // Row 4: TVOC
    display.setCursor(0, y);
    display.print("TVOC:");
    display.print(tvoc_ppb);
    display.print("ppb");
    y += dy;

    // Row 5: PM2.5
    display.setCursor(0, y);
    display.print("PM2.5:");
    display.print(pm25_ugm3, 1);
    display.print("ug/m3");
    y += dy;

    // Row 6: WiFi status 🔁 NEW ROW
    display.setCursor(0, y);
    display.print("WiFi:");
    if (wifi_ok) {
        display.print("OK");
    } else {
        display.print("--");
    }

    display.display();
}

/**
 * Show OTA update status on OLED
 * @param status  Status text (e.g. "Downloading...", "Updating...", "Done!")
 * @param pct     Progress percentage (0-100), or -1 for error state
 */
void display_showOTA(const char* status, int pct) {
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);

    // Header
    display.setCursor(0, 0);
    display.println("== OTA UPDATE ==");

    // Status text
    display.setCursor(0, 18);
    display.println(status);

    // Progress bar (if pct >= 0)
    if (pct >= 0) {
        display.setCursor(0, 34);
        display.print(pct);
        display.println("%");

        // Draw progress bar outline
        display.drawRect(0, 46, 128, 12, SSD1306_WHITE);
        // Fill progress
        int fillWidth = (int)((pct * 124) / 100);
        if (fillWidth > 0) {
            display.fillRect(2, 48, fillWidth, 8, SSD1306_WHITE);
        }
    }

    display.display();
}

#endif // DISPLAY_H
