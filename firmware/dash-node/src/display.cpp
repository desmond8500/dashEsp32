#include "display.h"

#ifndef DASH_DISPLAY

namespace ui {
void begin(FillFn, ToggleFn) {}
void loop() {}
bool enabled() { return false; }
}  // namespace ui

#else

#include <Arduino_GFX_Library.h>
#include <Wire.h>
#include "console.h"

// Brochage du JC3248W535 (écran QSPI AXS15231B + tactile I2C)
#define LCD_CS 45
#define LCD_SCK 47
#define LCD_D0 21
#define LCD_D1 48
#define LCD_D2 40
#define LCD_D3 39
#define LCD_BL 1
#define TOUCH_SDA 4
#define TOUCH_SCL 8
#define TOUCH_ADDR 0x3B
#define SCREEN_W 320
#define SCREEN_H 480

namespace ui {

static const uint32_t REFRESH_MS = 300;
static const uint32_t TOUCH_MS = 30;
static const uint32_t SLEEP_MS = 120000;  // écran éteint après 2 min sans toucher

// Couleurs RGB565
static const uint16_t C_BG = 0x10A2, C_PANEL = 0x2124, C_TEXT = 0xFFFF, C_MUTED = 0x9CD3,
                      C_OK = 0x2E8A, C_ERR = 0xD8A7, C_ON = 0x2E8A, C_OFF = 0x4208,
                      C_BORDER = 0x39E7;

static Arduino_DataBus *bus;
static Arduino_GFX *panel;
static Arduino_Canvas *gfx;
static FillFn fillFn;
static ToggleFn toggleFn;
static Model current;
static bool firstDraw = true;
static uint32_t lastRefresh = 0, lastTouchPoll = 0, lastActivity = 0;
static bool asleep = false, touching = false;

// Zones des boutons dessinés (même ordre que current.items)
struct Rect { int16_t x, y, w, h; };
static std::vector<Rect> buttons;

static void backlight(bool on) { digitalWrite(LCD_BL, on ? HIGH : LOW); }

static bool readTouch(int16_t &x, int16_t &y) {
  static const uint8_t cmd[11] = {0xb5, 0xab, 0xa5, 0x5a, 0x0, 0x0, 0x0, 0x8, 0x0, 0x0, 0x0};
  uint8_t d[8] = {0};
  Wire.beginTransmission(TOUCH_ADDR);
  Wire.write(cmd, sizeof(cmd));
  if (Wire.endTransmission() != 0) return false;
  if (Wire.requestFrom((uint8_t)TOUCH_ADDR, (uint8_t)sizeof(d)) != sizeof(d)) return false;
  for (auto &b : d) b = Wire.read();
  uint8_t points = d[1];
  if (points == 0 || points > 2) return false;
  x = ((d[2] & 0x0F) << 8) | d[3];
  y = ((d[4] & 0x0F) << 8) | d[5];
#ifdef DASH_TOUCH_SWAP_XY
  int16_t t = x; x = y; y = t;
#endif
#ifdef DASH_TOUCH_INVERT_X
  x = SCREEN_W - 1 - x;
#endif
#ifdef DASH_TOUCH_INVERT_Y
  y = SCREEN_H - 1 - y;
#endif
  return x >= 0 && x < SCREEN_W && y >= 0 && y < SCREEN_H;
}

static void text(int16_t x, int16_t y, const String &s, uint16_t color, uint8_t size = 2) {
  gfx->setTextSize(size);
  gfx->setTextColor(color);
  gfx->setCursor(x, y);
  gfx->print(s);
}

static String fit(const String &s, size_t maxChars) {
  return s.length() <= maxChars ? s : s.substring(0, maxChars - 1) + ".";
}

static void draw() {
  gfx->fillScreen(C_BG);

  // En-tête
  text(16, 16, fit(current.title, 24), C_TEXT, 2);

  // État Wi-Fi et hub
  gfx->fillRoundRect(12, 44, SCREEN_W - 24, 64, 8, C_PANEL);
  gfx->fillCircle(28, 61, 6, current.wifiOk ? C_OK : C_ERR);
  text(42, 54, fit(current.wifi, 22), C_TEXT, 2);
  gfx->fillCircle(28, 89, 6, current.hubOk ? C_OK : C_ERR);
  text(42, 82, fit(current.hub, 22), C_TEXT, 2);

  // Boutons des relais : 2 colonnes
  buttons.clear();
  const int16_t top = 124, gap = 10, cols = 2, bw = (SCREEN_W - 24 - gap) / cols, bh = 62;
  const int16_t maxRows = (SCREEN_H - top - 36) / (bh + gap);
  if (current.items.empty()) {
    text(16, top + 10, "Aucun relais configure.", C_MUTED, 2);
    text(16, top + 36, "Reglez les sorties dans", C_MUTED, 2);
    text(16, top + 56, "l'application DashEsp32.", C_MUTED, 2);
  }
  for (size_t i = 0; i < current.items.size() && (int)i < cols * maxRows; i++) {
    const Item &it = current.items[i];
    Rect r{(int16_t)(12 + (i % cols) * (bw + gap)), (int16_t)(top + (i / cols) * (bh + gap)), bw, bh};
    buttons.push_back(r);
    uint16_t fill = !it.enabled ? C_PANEL : (it.on ? C_ON : C_OFF);
    gfx->fillRoundRect(r.x, r.y, r.w, r.h, 10, fill);
    gfx->drawRoundRect(r.x, r.y, r.w, r.h, 10, C_BORDER);
    text(r.x + 10, r.y + 12, fit(it.label, 11), it.enabled ? C_TEXT : C_MUTED, 2);
    text(r.x + 10, r.y + 36, !it.enabled ? "hors ligne" : (it.on ? "ON" : "OFF"),
         it.enabled ? C_TEXT : C_MUTED, 2);
  }

  // Pied de page
  text(16, SCREEN_H - 22, fit(current.footer, 40), C_MUTED, 1);
  gfx->flush();
}

void begin(FillFn fill, ToggleFn toggle) {
  fillFn = fill;
  toggleFn = toggle;
  pinMode(LCD_BL, OUTPUT);
  backlight(false);
  bus = new Arduino_ESP32QSPI(LCD_CS, LCD_SCK, LCD_D0, LCD_D1, LCD_D2, LCD_D3);
  panel = new Arduino_AXS15231B(bus, GFX_NOT_DEFINED, 0, false, SCREEN_W, SCREEN_H);
  gfx = new Arduino_Canvas(SCREEN_W, SCREEN_H, panel, 0, 0, 0);
  if (!gfx->begin()) {
    Con.println("Ecran : initialisation impossible");
    gfx = nullptr;
    return;
  }
  gfx->fillScreen(C_BG);
  text(16, 220, "DashEsp32", C_TEXT, 3);
  text(16, 256, "Demarrage...", C_MUTED, 2);
  gfx->flush();
  backlight(true);
  Wire.begin(TOUCH_SDA, TOUCH_SCL, 400000);
  lastActivity = millis();
}

void loop() {
  if (!gfx) return;
  uint32_t now = millis();

  if (now - lastTouchPoll >= TOUCH_MS) {
    lastTouchPoll = now;
    int16_t x, y;
    bool down = readTouch(x, y);
    if (down && !touching) {  // nouvel appui
      lastActivity = now;
      if (asleep) {
        asleep = false;  // le premier appui ne fait que rallumer l'écran
        backlight(true);
      } else {
        for (size_t i = 0; i < buttons.size() && i < current.items.size(); i++) {
          const Rect &r = buttons[i];
          if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
            if (current.items[i].enabled && toggleFn) toggleFn(current.items[i]);
            lastRefresh = 0;  // rafraîchit vite après l'action
            break;
          }
        }
      }
    }
    touching = down;
  }

  if (!asleep && now - lastActivity > SLEEP_MS) {
    asleep = true;
    backlight(false);
  }

  if (now - lastRefresh >= REFRESH_MS) {
    lastRefresh = now;
    Model m;
    fillFn(m);
    if (firstDraw || !(m == current)) {
      current = m;
      firstDraw = false;
      draw();
    }
  }
}

bool enabled() { return gfx != nullptr; }

}  // namespace ui

#endif
