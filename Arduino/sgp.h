#pragma once
#include <Adafruit_SGP30.h>
#include <math.h>

namespace _sgp_mod {
  static Adafruit_SGP30 sgp;
  static bool inited = false;
}

static inline uint32_t _sgp_abs_humidity(float T, float RH){
  double ah = 216.7 * ((RH/100.0) * 6.112 * exp((17.62*T)/(243.12+T)) / (273.15+T));
  return (uint32_t)(1000.0 * ah); // mg/m^3
}

static inline bool sgp_init(){
  using namespace _sgp_mod;
  inited = sgp.begin();
  if (inited) sgp.IAQinit();
  return inited;
}

// If T/RH are provided (not NaN), humidity-compensate before measure.
static inline bool sgp_read(uint16_t& eco2, uint16_t& tvoc, float T=NAN, float RH=NAN){
  using namespace _sgp_mod;
  if (!inited) return false;
  if (!isnan(T) && !isnan(RH)) {
    sgp.setHumidity(_sgp_abs_humidity(T, RH));
  }
  bool ok = sgp.IAQmeasure();
  eco2 = ok ? sgp.eCO2 : 0;
  tvoc = ok ? sgp.TVOC : 0;
  return ok;
}
