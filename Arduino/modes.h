#ifndef MODES_H
#define MODES_H

#include <stdint.h>

enum RunMode : uint8_t {
  MODE_00_TEST_LOCAL_NO_WIFI_NO_SEND_NO_SLEEP = 0, // 00
  MODE_01_DEPLOY_OLED_ON_SLEEP_SEND_DB        = 1, // 01
  MODE_10_DEPLOY_OLED_OFF_SLEEP_SEND_DB       = 2, // 10
  MODE_11_CALIBRATION                         = 3  // 11
};

#endif
