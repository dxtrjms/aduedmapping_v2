#pragma once
#include <Adafruit_PM25AQI.h>

namespace _pm_mod {
  static Adafruit_PM25AQI pm25;
  static HardwareSerial* port = nullptr;
  static bool inited = false;
}

static inline bool pm_init(HardwareSerial& serialPort, int rx=16, int tx=17){
  using namespace _pm_mod;
  port = &serialPort;
  port->begin(9600, SERIAL_8N1, rx, tx);
  delay(100);
  inited = pm25.begin_UART(port);
  return inited;
}

static inline bool pm_read(float& pm25_value_env){
  using namespace _pm_mod;
  if (!inited) { pm25_value_env = -1.0f; return false; }
  PM25_AQI_Data d;
  bool ok = pm25.read(&d);
  pm25_value_env = ok ? d.pm25_env : -1.0f; // use environmental (ATM) µg/m³
  return ok;
}
