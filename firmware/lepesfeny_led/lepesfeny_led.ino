// Lépésfény – LED controller for an ESP32 and a WS2812B ("NeoPixel") strip.
//
// The web app connects over Bluetooth LE and writes one 18-byte frame per
// update: 9 pads x RGB565 (big endian), pad 0 = top-left of the 3x3 grid,
// row by row. Every pad is a run of LEDS_PER_PAD LEDs on a single strip.
//
// Arduino IDE: board "ESP32 Dev Module" (esp32 core by Espressif),
// library "Adafruit NeoPixel".

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <Adafruit_NeoPixel.h>

// ---- adjust to your build ---------------------------------------------------
const uint8_t LED_PIN = 5;          // GPIO wired to the strip's DIN
const uint16_t LEDS_PER_PAD = 8;    // LEDs lighting one pad
const uint8_t MAX_BRIGHTNESS = 120; // 0..255; lower = less current
// Position on the strip (0 = first run of LEDs) of each pad. Change it if the
// strip snakes through the pads, e.g. {0, 1, 2, 5, 4, 3, 6, 7, 8}.
const uint8_t PAD_ORDER[9] = {0, 1, 2, 3, 4, 5, 6, 7, 8};
// -----------------------------------------------------------------------------

#define SERVICE_UUID "8f5a0001-3c1e-4b7a-9d2f-6a1b0c5e7d10"
#define FRAME_UUID "8f5a0002-3c1e-4b7a-9d2f-6a1b0c5e7d10"

const size_t FRAME_BYTES = 18;
const unsigned long FRAME_TIMEOUT_MS = 3000;

Adafruit_NeoPixel strip(9 * LEDS_PER_PAD, LED_PIN, NEO_GRB + NEO_KHZ800);

portMUX_TYPE frameLock = portMUX_INITIALIZER_UNLOCKED;
uint8_t pendingFrame[FRAME_BYTES];
volatile bool frameReady = false;
volatile bool connected = false;
unsigned long lastFrameAt = 0;

class FrameCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    if (characteristic->getLength() < FRAME_BYTES) return;
    portENTER_CRITICAL(&frameLock);
    memcpy(pendingFrame, characteristic->getData(), FRAME_BYTES);
    frameReady = true;
    portEXIT_CRITICAL(&frameLock);
  }
};

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *server) override { connected = true; }
  void onDisconnect(BLEServer *server) override {
    connected = false;
    BLEDevice::startAdvertising();
  }
};

void fillPad(uint8_t pad, uint8_t r, uint8_t g, uint8_t b) {
  const uint16_t first = PAD_ORDER[pad] * LEDS_PER_PAD;
  for (uint16_t i = 0; i < LEDS_PER_PAD; i++) strip.setPixelColor(first + i, r, g, b);
}

void showFrame(const uint8_t *frame) {
  for (uint8_t pad = 0; pad < 9; pad++) {
    const uint16_t v = (uint16_t(frame[pad * 2]) << 8) | frame[pad * 2 + 1];
    const uint8_t r = ((v >> 11) & 0x1f) << 3;
    const uint8_t g = ((v >> 5) & 0x3f) << 2;
    const uint8_t b = (v & 0x1f) << 3;
    fillPad(pad, r, g, b);
  }
  strip.show();
}

void setup() {
  strip.begin();
  strip.setBrightness(MAX_BRIGHTNESS);
  strip.clear();
  strip.show();

  BLEDevice::init("Lepesfeny");
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  BLEService *service = server->createService(SERVICE_UUID);
  BLECharacteristic *frame = service->createCharacteristic(
      FRAME_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  frame->setCallbacks(new FrameCallbacks());
  service->start();

  BLEAdvertising *advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
}

void loop() {
  uint8_t frame[FRAME_BYTES];
  bool haveFrame = false;
  portENTER_CRITICAL(&frameLock);
  if (frameReady) {
    memcpy(frame, pendingFrame, FRAME_BYTES);
    frameReady = false;
    haveFrame = true;
  }
  portEXIT_CRITICAL(&frameLock);

  const unsigned long now = millis();
  if (haveFrame) {
    showFrame(frame);
    lastFrameAt = now;
  } else if (!connected) {
    // Waiting for the app: the centre pad breathes blue.
    const float phase = (now % 3000) / 3000.0f;
    const uint8_t level = uint8_t(40.0f * (0.5f - 0.5f * cosf(phase * 2.0f * PI)));
    strip.clear();
    fillPad(4, 0, 0, level);
    strip.show();
    delay(30);
  } else if (lastFrameAt != 0 && now - lastFrameAt > FRAME_TIMEOUT_MS) {
    // Connected but the app went quiet (tab in the background): lights off.
    strip.clear();
    strip.show();
    lastFrameAt = 0;
  }
  delay(2);
}
