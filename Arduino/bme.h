#pragma once
#include <Adafruit_BME280.h>

namespace _bme_mod {
  static Adafruit_BME280 bme;
  static bool inited = false;
}

static inline bool bme_init(uint8_t addr1=0x76, uint8_t addr2=0x77){
  using namespace _bme_mod;
  inited = bme.begin(addr1) || bme.begin(addr2);
  return inited;
}

static inline bool bme_read(float& T, float& RH, float& P){
  using namespace _bme_mod;
  if (!inited) return false;
  T  = bme.readTemperature();
  RH = bme.readHumidity();
  P  = bme.readPressure()/100.0f; // hPa
  return !(isnan(T) || isnan(RH) || isnan(P));
}
