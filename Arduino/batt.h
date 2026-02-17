#pragma once
#include <Arduino.h>

// Battery monitor (ESP32 ADC1). Inline implementation (no .cpp needed).

namespace _batt_cfg {
  static int   PIN = 35;
  static float RTOP = 68000.0f, RBOT = 15000.0f;
  static float SCALE = (68000.0f + 15000.0f) / 15000.0f;
  static float VBAT0 = 6.60f, VBAT100 = 8.40f;
}

static inline void batt_init(int adcPin, float rtop, float rbot, float v0, float v100){
  _batt_cfg::PIN = adcPin;
  _batt_cfg::RTOP = rtop; _batt_cfg::RBOT = rbot;
  _batt_cfg::SCALE = (rtop + rbot) / rbot;
  _batt_cfg::VBAT0 = v0; _batt_cfg::VBAT100 = v100;
  analogReadResolution(12);
  analogSetPinAttenuation(_batt_cfg::PIN, ADC_11db);
}

static inline float batt_read_voltage(){
  analogSetPinAttenuation(_batt_cfg::PIN, ADC_11db);
  const int N=10; long mv=0;
  for(int i=0;i<N;i++){ mv += analogReadMilliVolts(_batt_cfg::PIN); delay(2); }
  float v_adc = (mv/(float)N)/1000.0f;
  return v_adc * _batt_cfg::SCALE;
}

static inline int batt_percent(float vbat){
  float t = (vbat - _batt_cfg::VBAT0) / (_batt_cfg::VBAT100 - _batt_cfg::VBAT0);
  if (t < 0) t = 0; if (t > 1) t = 1;
  return (int)(t*100.0f + 0.5f);
}
