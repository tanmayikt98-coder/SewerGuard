#pragma once

// =====================================================================================
// SEWERGUARD ESP32 WI-FI & BACKEND CONFIGURATION
// =====================================================================================
// Edit WIFI_SSID and WIFI_PASSWORD below before uploading to your ESP32,
// OR send "wifi:YOUR_SSID,YOUR_PASSWORD" over the Serial Monitor (115200 baud).

#define WIFI_SSID               "YOUR_WIFI_SSID"
#define WIFI_PASSWORD           "YOUR_WIFI_PASSWORD"

// Deployed SewerGuard FastAPI Backend (HTTPS)
// For local testing on the same Wi-Fi network, you can temporarily use e.g.:
//   "http://192.168.1.50:8001"
#define BACKEND_BASE_URL        "https://sewerguard-6t1t.onrender.com"
#define TELEMETRY_ENDPOINT      "/api/sensors"
#define RFID_SCAN_ENDPOINT      "/api/workers/scan"

#define DEVICE_ID               "ESP32-SEWER-01"
#define FIRMWARE_VERSION        "2.3.0"

// Network Timing & Offline Queue Settings
#define WIFI_RECONNECT_MIN_MS   5000UL
#define WIFI_RECONNECT_MAX_MS   30000UL
#define HTTP_TIMEOUT_MS         8000
#define OFFLINE_QUEUE_CAPACITY  60      // Holds ~2 minutes of 2s readings while underground/offline
#define RFID_QUEUE_CAPACITY     16

// =====================================================================================
// CONFIGURABLE LOCAL SAFETY THRESHOLDS (Used independently of Wi-Fi / Website)
// =====================================================================================
// MQ-7 (CO) and MQ-4 (Methane) Raw 12-bit ADC thresholds (0 - 4095).
// IMPORTANT: Raw ADC counts are NOT calibrated ppm. Do not treat them as ppm.
#define CO_WARNING_RAW          2000
#define CO_DANGER_RAW           3000
#define METHANE_WARNING_RAW     2000
#define METHANE_DANGER_RAW      3000
#define MQ_MIN_VALID_RAW        10      // <=10 raw ADC (~0 mV) flags unpowered/disconnected sensor

// Voltage divider scaling applied to MQ 5V -> ESP32 3.3V ADC1 input:
// V_sensor = V_adc * (R_top + R_bottom) / R_bottom
// Example: 4.7k top + 10k bottom => (4700 + 10000) / 10000 = 1.47f
#define MQ_VDIV_SCALE           1.47f

// Dual JSN-SR04T Waterproof Ultrasonic Thresholds (Distance from top DOWN to water surface)
// NOTE: JSN-SR04T has a physical minimum blind zone of ~20 cm.
// Warning (<35 cm) and Danger (<23 cm) sit just above the 20 cm transducer blind zone.
#define WATER_WARNING_CM        35.0f
#define WATER_DANGER_CM         23.0f
#define JSN_MIN_BLIND_ZONE_CM   20.0f
#define JSN_MAX_DISTANCE_CM     450.0f

// Optional Fan Override: false = fan runs on gas warning/danger (existing logic),
// true = fan also runs on water/fall DANGER.
#define FAN_ON_ALL_DANGER       false

// Optional Manual Emergency Pushbutton GPIO (-1 = disabled).
// Only set to an actual wired active-LOW button GPIO (with GND connection).
#define EMERGENCY_BTN_PIN       -1
