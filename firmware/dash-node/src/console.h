#pragma once
// Console série : logs et commandes JSON de l'application.
// Sur l'ESP32-S3, elle écoute et écrit à la fois sur l'UART0 (puce USB-série
// type CH340) et sur l'USB natif (USB-Serial-JTAG), pour fonctionner quel que
// soit le port USB par lequel la carte est branchée.
#include <Arduino.h>

#if defined(ARDUINO_USB_MODE) && ARDUINO_USB_MODE && !ARDUINO_USB_CDC_ON_BOOT
#define DASH_DUAL_CONSOLE 1
#endif

class Console : public Stream {
 public:
  void begin(unsigned long baud);
  size_t write(uint8_t c) override;
  size_t write(const uint8_t *buf, size_t n) override;
  int available() override;
  int read() override;
  int peek() override;
  void flush() override;
  using Print::write;
};

extern Console Con;
