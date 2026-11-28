#include "console.h"

Console Con;

void Console::begin(unsigned long baud) {
  Serial.begin(baud);
#ifdef DASH_DUAL_CONSOLE
  USBSerial.setTxTimeoutMs(0);  // ne bloque pas si aucun PC n'écoute
  USBSerial.begin();
#endif
}

size_t Console::write(uint8_t c) { return write(&c, 1); }

size_t Console::write(const uint8_t *buf, size_t n) {
  Serial.write(buf, n);
#ifdef DASH_DUAL_CONSOLE
  USBSerial.write(buf, n);
#endif
  return n;
}

int Console::available() {
  int a = Serial.available();
#ifdef DASH_DUAL_CONSOLE
  if (a <= 0) a = USBSerial.available();
#endif
  return a;
}

int Console::read() {
  if (Serial.available() > 0) return Serial.read();
#ifdef DASH_DUAL_CONSOLE
  if (USBSerial.available() > 0) return USBSerial.read();
#endif
  return -1;
}

int Console::peek() {
  if (Serial.available() > 0) return Serial.peek();
#ifdef DASH_DUAL_CONSOLE
  if (USBSerial.available() > 0) return USBSerial.peek();
#endif
  return -1;
}

void Console::flush() {
  Serial.flush();
#ifdef DASH_DUAL_CONSOLE
  USBSerial.flush();
#endif
}
