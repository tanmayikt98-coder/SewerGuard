#pragma once

// =====================================================================================
// SEWERGUARD ESP32 HARDWARE, WI-FI & SAFETY CONFIGURATION
// =====================================================================================
// Credentials are kept in the git-ignored firmware/include/wifi_secrets.h file.
// If wifi_secrets.h is absent (e.g. fresh clone), placeholders allow compilation and
// credentials can still be entered at runtime via Serial: wifi:SSID,PASSWORD
#if defined(__has_include)
  #if __has_include("wifi_secrets.h")
    #include "wifi_secrets.h"
  #endif
#endif

#ifndef WIFI_SSID
  #define WIFI_SSID             "YOUR_WIFI_SSID"
#endif
#ifndef WIFI_PASSWORD
  #define WIFI_PASSWORD         "YOUR_WIFI_PASSWORD"
#endif

// =====================================================================================
// 1. BACKEND CLOUD ENDPOINTS
// =====================================================================================
#define BACKEND_BASE_URL        "https://sewerguard-6t1t.onrender.com"
#define TELEMETRY_ENDPOINT      "/api/sensors"
#define RFID_SCAN_ENDPOINT      "/api/workers/scan"

#define DEVICE_ID               "ESP32-SEWER-01"
#define FIRMWARE_VERSION        "2.5.0"

// =====================================================================================
// 2. VERIFIED GPIO PIN ASSIGNMENTS & HARDWARE POLARITY
// =====================================================================================
// Preserved actual working assignments from physical hardware wiring:
#define MQ7_PIN                 34      // MQ-7 CO analog input (ADC1_CH6, Wi-Fi safe)
#define MQ4_PIN                 35      // MQ-4 Methane analog input (ADC1_CH7, Wi-Fi safe)

#define WATER1_TRIG             16      // JSN-SR04T #1 Trigger
#define WATER1_ECHO             17      // JSN-SR04T #1 Echo (via 5V -> 3.3V divider)

#define RFID_SS                 5       // MFRC522 SDA / SS (3.3V logic)
#define RFID_RST                21      // MFRC522 RST (Confirmed GPIO 21)
#define RFID_SCK                18      // MFRC522 VSPI SCK
#define RFID_MISO               19      // MFRC522 VSPI MISO
#define RFID_MOSI               23      // MFRC522 VSPI MOSI

// Three-colour status LED configuration:
// Set LED_MODE_DISCRETE = false for a 3-channel RGB LED (R=13, G=14, B=4).
// Set LED_MODE_DISCRETE = true if using 3 separate discrete LEDs (Red=13, Yellow=14, Blue=4).
#define LED_MODE_DISCRETE       false
#define LED_DISCRETE_ACTIVE_HIGH true
#define RGB_RED_PIN             13      // Red LED / RGB Red channel (Confirmed GPIO 13)
#define RGB_GREEN_PIN           14      // Yellow LED (discrete) or RGB Green channel (GPIO 14)
#define RGB_BLUE_PIN            4       // Blue SAFE LED / RGB Blue channel (Confirmed GPIO 4)
#define LED_YELLOW_PIN          14      // Used when LED_MODE_DISCRETE == true
#define LED_GREEN_PIN           -1      // Optional dedicated Green LED GPIO (-1 = not fitted)
#define RGB_COMMON_ANODE        true    // true = Common-Anode (LOW=ON), false = Common-Cathode (HIGH=ON)
#define RGB_PWM_FREQ_HZ         1000    // LEDC PWM frequency for balanced common-anode color mixing
#define RGB_PWM_RES_BITS        8       // 8-bit duty cycle (0-255)
#define RGB_YELLOW_RED_PWM      75      // Red duty for balanced YELLOW (prevents red overpowering green)
#define RGB_YELLOW_GREEN_PWM    255     // Green duty for balanced YELLOW

// Normal SAFE LED color:
// true  = GREEN LED ON (only use when physical Green LED/channel is fitted)
// false = BLUE LED ON as SAFE indicator (when Red/Yellow/Blue LEDs are fitted)
#define SAFE_LED_GREEN          false

#define BUZZER_PIN              32      // Active Buzzer (GPIO 32)
#define BUZZER_ACTIVE_HIGH      true    // true = HIGH sounds buzzer

#define RELAY_PIN               27      // 12V Fan Relay Module (Confirmed GPIO 27)
#define RELAY_ACTIVE_LOW        true    // true = Active-LOW relay (LOW=ON), false = Active-HIGH

// Conflict-free assignments for dual ultrasonic #2 & MPU6050 I2C
// (Moved off GPIO 4/13/21 because those are wired to RGB Blue/Red and RFID RST)
#define WATER2_TRIG             25      // JSN-SR04T #2 Trigger
#define WATER2_ECHO             26      // JSN-SR04T #2 Echo (via 5V -> 3.3V divider)

#define I2C_SDA_PIN             33      // MPU6050 SDA (GPIO 33; GPIO 21 is used by RFID RST)
#define I2C_SCL_PIN             22      // MPU6050 SCL (GPIO 22)

// Optional Manual Emergency Pushbutton GPIO (-1 = disabled).
// Only set to an actual wired active-LOW button GPIO with pull-up resistor.
#define EMERGENCY_BTN_PIN       -1

// Sensor Enable / Presence Requirements:
// Set to true for full hardware setup. If a sensor is disconnected while true,
// the system detects SENSOR ERROR (CAUTION/fault) and never reports SAFE.
#define ENABLE_WATER2_SENSOR    true
#define ENABLE_MPU6050_SENSOR   true

// =====================================================================================
// 3. WI-FI, HTTP & TRANSMISSION TIMING (NON-BLOCKING)
// =====================================================================================
#define WIFI_CONNECT_TIMEOUT_MS 20000UL // Allow up to 20s for hotspot scan + WPA2/DHCP
#define WIFI_RECONNECT_MIN_MS   5000UL  // Initial reconnect retry backoff
#define WIFI_RECONNECT_MAX_MS   30000UL // Max reconnect retry backoff
#define WIFI_TX_POWER_LEVEL     WIFI_POWER_17dBm // Reduces RF TX brownout spikes on USB power
#define HTTP_TIMEOUT_MS         15000   // Allows Render free-tier cold start (~15s) on Core 0
#define SENSOR_SAMPLE_MS        500UL   // Local sensor acquisition & safety control rate (0.5s)
#define TELEMETRY_INTERVAL_MS   2000UL  // Cloud transmission & serial telemetry interval (2.0s)
#define OFFLINE_QUEUE_CAPACITY  45      // Circular queue holding ~90s of readings while offline
#define RFID_QUEUE_CAPACITY     16
#define RFID_DEBOUNCE_MS        3000UL  // Ignore repeated reads of same badge within 3s
#define RFID_PRESENCE_TIMEOUT_MS 0UL    // 0 = worker stays checked-in until cleared/next scan

// =====================================================================================
// 4. CONFIGURABLE SAFETY THRESHOLDS, HYSTERESIS & CALIBRATION
// =====================================================================================
// IMPORTANT: MQ-7 and MQ-4 raw 12-bit ADC counts (0 - 4095) are NOT calibrated ppm
// and are NOT safety-certified gas thresholds.
// Keep MQ_CALIBRATED = false unless proper clean-air R0 + gas curve calibration is done.
#define MQ_CALIBRATED           false
#define MQ_PREHEAT_WARMUP_MS    60000UL // 60s initial MQ heater stabilization period
#define MQ7_HAS_HEATER_CYCLE    false   // Standard 4-pin MQ-7 module has fixed 5V heater (no MOSFET switch)
#define MQ7_HEATER_PIN          -1      // Only set if external transistor/MOSFET heater driver is wired

#define CO_WARNING_RAW          2000    // CAUTION threshold (raw ADC)
#define CO_DANGER_RAW           3000    // DANGER threshold (raw ADC)
#define CO_CRITICAL_RAW         3400    // CRITICAL / EMERGENCY threshold (raw ADC)
#define METHANE_WARNING_RAW     2000    // CAUTION threshold (raw ADC)
#define METHANE_DANGER_RAW      3000    // DANGER threshold (raw ADC)
#define METHANE_CRITICAL_RAW    3400    // CRITICAL / EMERGENCY threshold (raw ADC)

// Hysteresis prevents relay/LED/buzzer chattering around threshold boundaries
#define GAS_WARN_HYST_RAW       150     // Clears gas warning below (WARNING - 150)
#define GAS_DANGER_HYST_RAW     200     // Clears gas danger below (DANGER - 200)
#define MQ_MIN_VALID_RAW        10      // <= 10 raw (~0 mV) flags disconnected/unpowered MQ sensor

// Voltage divider scaling applied to MQ 5V -> ESP32 3.3V ADC1 input:
// V_sensor = V_adc * (R_top + R_bottom) / R_bottom (4.7k + 10k => 1.47f)
#define MQ_VDIV_SCALE           1.47f

// Dual JSN-SR04T Waterproof Ultrasonic Calibration & Thresholds
// Water level % = ((WATER_EMPTY_DISTANCE_CM - Current_distance_cm) / WATER_TANK_DEPTH_CM) * 100
// IMPORTANT: JSN-SR04T ECHO is 5V logic and MUST use a voltage divider to <= 3.3V for ESP32 GPIO.
// Physical minimum blind zone of JSN-SR04T is ~20 cm.
#define WATER_EMPTY_DISTANCE_CM 200.0f  // Empty reference clearance from sensor to bottom (cm)
#define WATER_TANK_DEPTH_CM     180.0f  // Usable water depth range above 20cm blind zone (cm)
#define WATER_CAUTION_PCT       55.0f   // >= 55% => CAUTION (Water rising)
#define WATER_DANGER_PCT        75.0f   // >= 75% => DANGER (High water level)
#define WATER_CRITICAL_PCT      90.0f   // >= 90% => CRITICAL (Emergency water level)
#define WATER_HYST_PCT          4.0f    // Percentage hysteresis to prevent relay/LED chatter

// Direct clearance safety floors (guarding near JSN-SR04T 20cm blind zone)
#define WATER_WARNING_CM        35.0f   // < 35 cm => HIGH WATER CAUTION
#define WATER_DANGER_CM         23.0f   // < 23 cm => CRITICAL WATER DANGER
#define WATER_HYST_CM           3.0f    // Clears warning >= 38 cm, danger >= 26 cm
#define JSN_MIN_BLIND_ZONE_CM   20.0f
#define JSN_MAX_DISTANCE_CM     450.0f

// Recovery & Relay Anti-Chatter Timing
#define DANGER_MIN_HOLD_MS      5000UL  // Minimum time DANGER stays latched after trigger
#define RECOVERY_STABLE_MS      3000UL  // Duration readings must stay safe before stepping down
#define RELAY_MIN_DWELL_MS      2000UL  // Minimum delay before turning relay OFF after turning ON

// Fan & Buzzer Emergency Policy:
// SAFETY WARNING: Standard 12V DC fans and open relay modules are NOT ATEX/IECEx
// explosion-proof certified for potentially explosive methane atmospheres.
#define FAN_ON_GAS_WARNING      true    // Pre-purge ventilation on gas caution
#define FAN_ON_DANGER           true    // Activate ventilation fan on DANGER
#define FAN_ON_CRITICAL         true    // Activate ventilation fan on CRITICAL / EMERGENCY
#define FAN_ON_ALL_DANGER       false   // true = also run fan during non-gas DANGER (water/fall)
#define BUZZER_ON_DANGER        true    // Sound buzzer on DANGER as well as CRITICAL
