/*
 * =====================================================================================
 *  SEWERGUARD - Intelligent Confined-Space Entry, Worker Monitoring & Rescue System
 * =====================================================================================
 *  Target Hardware : ESP32 Development Kit (esp32dev)
 *  Framework       : Arduino / PlatformIO (C++)
 *  Baud Rate       : 115200
 *  Version         : 2.4.0 (Verified Pinout + Hysteresis + Wi-Fi/HTTPS + Serial Commands)
 *
 *  Verified Hardware Pin Mapping (Configured in include/wifi_config.h):
 *   - MQ-7 CO Gas       : Analog GPIO 34 (ADC1_CH6, Wi-Fi safe)
 *   - MQ-4 Methane Gas  : Analog GPIO 35 (ADC1_CH7, Wi-Fi safe)
 *   - JSN-SR04T #1      : Waterproof Ultrasonic (TRIG: GPIO 16, ECHO: GPIO 17 + Divider)
 *   - JSN-SR04T #2      : Waterproof Ultrasonic (TRIG: GPIO 25, ECHO: GPIO 26 + Divider)
 *   - MFRC522 RFID      : VSPI (SS: GPIO 5, RST: GPIO 21, SCK: 18, MISO: 19, MOSI: 23)
 *   - IMU (MPU6050/6500): I2C (SDA: GPIO 33, SCL: GPIO 22)
 *   - RGB Status LED    : Common-Anode (RED: GPIO 13, GREEN: GPIO 14, BLUE: GPIO 4)
 *   - Buzzer            : Active Buzzer (GPIO 32)
 *   - 12V Fan Relay     : Active-LOW Relay (GPIO 27)
 *
 *  IMPORTANT SAFETY NOTICE:
 *   - All local safety evaluation and hardware control (RGB LED, Buzzer, Fan Relay)
 *     execute automatically on Core 1 immediately after boot with ZERO dependency on
 *     Wi-Fi, internet connectivity, or an open Serial Monitor.
 *   - Wi-Fi & HTTPS cloud telemetry run asynchronously on Core 0 with an offline queue.
 *   - Raw MQ ADC readings are NOT calibrated gas ppm and are NOT safety-certified.
 *   - No oxygen sensor is installed; oxygen values are never fabricated.
 *
 *  OPERATING MODES:
 *   FIRMWARE_MODE 0 : FULL INTEGRATED SYSTEM (Production SewerGuard Operation)
 *   FIRMWARE_MODE 1 : DIAGNOSTIC - Standalone IMU (MPU6050 / MPU6500) Test
 *   FIRMWARE_MODE 2 : DIAGNOSTIC - Standalone Dual JSN-SR04T Ultrasonic Test
 *   FIRMWARE_MODE 3 : DIAGNOSTIC - Standalone MFRC522 RFID Scanner Test
 * =====================================================================================
 */

#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <MFRC522.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <math.h>
#include <string.h>

#include "wifi_config.h"

// =====================================================================================
// 1. FIRMWARE MODE SELECTOR & POLARITY MACROS
// =====================================================================================
#define FIRMWARE_MODE 0   // 0: Full System, 1: IMU Diag, 2: Ultrasonic Diag, 3: RFID Diag

#if RELAY_ACTIVE_LOW
  #define RELAY_ACTIVE    LOW
  #define RELAY_INACTIVE  HIGH
#else
  #define RELAY_ACTIVE    HIGH
  #define RELAY_INACTIVE  LOW
#endif

#if RGB_COMMON_ANODE
  #define RGB_ON          LOW
  #define RGB_OFF         HIGH
#else
  #define RGB_ON          HIGH
  #define RGB_OFF         LOW
#endif

#if LED_DISCRETE_ACTIVE_HIGH
  #define LED_DISC_ON     HIGH
  #define LED_DISC_OFF    LOW
#else
  #define LED_DISC_ON     LOW
  #define LED_DISC_OFF    HIGH
#endif

#if BUZZER_ACTIVE_HIGH
  #define BUZZER_ON       HIGH
  #define BUZZER_OFF      LOW
#else
  #define BUZZER_ON       LOW
  #define BUZZER_OFF      HIGH
#endif

// =====================================================================================
// 2. FALL DETECTION & TIMING CONFIGURATION
// =====================================================================================
#define FALL_IMPACT_THRESHOLD   24.5f   // Acceleration spike threshold (~2.5g in m/s^2)
#define FALL_GYRO_THRESHOLD     2.2f    // Rotational angular velocity threshold (~126 deg/s)
#define REST_ACCEL_MIN          7.5f    // Normal 1g gravity lower bound post-impact (m/s^2)
#define REST_ACCEL_MAX          12.0f   // Normal 1g gravity upper bound post-impact (m/s^2)
#define REST_GYRO_MAX           1.0f    // Worker stationary threshold post-impact (rad/s)
#define REST_SETTLE_MS          600     // Stabilization delay after impact spike
#define REST_CONFIRM_WINDOW_MS  1500    // Immobile duration required to confirm a fall

#define FAST_MPU_INTERVAL_MS    50      // IMU sampling interval (20 Hz)
#define ULTRASONIC_SPACING_MS   120     // Separation between Ultrasonic #1 and #2 (prevents crosstalk)
#define URGENT_ENQUEUE_MIN_MS   500     // Throttle urgent cloud push packets
#define SENSOR_RETRY_INTERVAL   10000UL // Background retry interval for offline IMU/RFID

// IMU Register Map (Shared by MPU6050 0x68 and MPU6500 0x70)
#define IMU_REG_SMPLRT_DIV      0x19
#define IMU_REG_CONFIG          0x1A
#define IMU_REG_GYRO_CONFIG     0x1B
#define IMU_REG_ACCEL_CONFIG    0x1C
#define IMU_REG_ACCEL_XOUT_H    0x3B
#define IMU_REG_PWR_MGMT_1      0x6B
#define IMU_REG_PWR_MGMT_2      0x6C
#define IMU_REG_WHO_AM_I        0x75

// =====================================================================================
// 3. HARDWARE OBJECTS & STRUCTS
// =====================================================================================
MFRC522 rfid(RFID_SS, RFID_RST);
Adafruit_MPU6050 mpu;
Preferences wifiPrefs;

enum ImuDriverMode {
    IMU_NONE = 0,
    IMU_ADAFRUIT_MPU6050 = 1,   // Genuine MPU6050 (WHO_AM_I == 0x68)
    IMU_COMPAT_MPU6500   = 2    // MPU6500 / MPU925x family (WHO_AM_I == 0x70 / 0x71 / 0x73)
};

enum UltrasonicDiagStatus {
    US_OK = 0,
    US_ERR_ECHO_STUCK_HIGH = 1,
    US_ERR_TIMEOUT = 2,
    US_ERR_BLIND_ZONE = 3,
    US_ERR_OUT_OF_RANGE = 4,
    US_DISABLED = 5
};

#define US_FILTER_WINDOW 5

struct UltrasonicSensor {
    float distanceCm;
    float waterLevelPct;
    float samples[US_FILTER_WINDOW];
    uint8_t sampleCount;
    uint8_t sampleIdx;
    unsigned long lastPulseUs;
    UltrasonicDiagStatus lastDiag;
    bool isOnline;
    uint8_t failStreak;
    uint8_t validStreak;
};

struct GasChannelFilter {
    bool initialized;
    float emaRaw;
    float emaMv;
};

enum SafetyTier {
    TIER_SAFE = 0,
    TIER_CAUTION = 1,
    TIER_DANGER = 2,
    TIER_CRITICAL = 3
};

enum FallState {
    FALL_IDLE = 0,
    FALL_IMPACT_TRIGGERED = 1,
    FALL_VERIFYING_REST = 2,
    FALL_CONFIRMED = 3
};

enum ManualBuzzerOverride {
    BUZ_AUTO = 0,
    BUZ_TEST_ON = 1,
    BUZ_TEST_OFF = 2
};

struct TelemetryPacket {
    char deviceId[32];
    char workerUid[32];
    char imuChip[32];
    char safetyStatus[12];
    char ledState[16];
    char statusReason[192];
    int coRaw;
    int coMv;
    int methaneRaw;
    int methaneMv;
    float water1Cm;
    float water2Cm;
    float water1Pct;
    float water2Pct;
    bool water1Online;
    bool water2Online;
    bool mpuOnline;
    float accelX;
    float accelY;
    float accelZ;
    float accelMag;
    float gyroX;
    float gyroY;
    float gyroZ;
    float gyroMag;
    float imuTempC;
    bool fallDetected;
    bool rfidOnline;
    bool workerPresent;
    bool gasSensorsValid;
    bool waterSensorsValid;
    bool gasDanger;
    bool gasWarning;
    bool waterDanger;
    bool waterWarning;
    bool workerEmergency;
    bool criticalEmergency;
    bool sensorFault;
    bool buzzerOn;
    bool fanOn;
    bool mqPreheating;
    bool mqCalibrated;
    unsigned long uptimeMs;
};

struct RfidScanPacket {
    char uid[32];
};

// =====================================================================================
// 4. GLOBAL STATE VARIABLES
// =====================================================================================
// Analog Gas Sensor Readings
int coRaw = 0;
int coMv = 0;
int coSensorMv = 0;
int methaneRaw = 0;
int methaneMv = 0;
int methaneSensorMv = 0;
GasChannelFilter coFilter = {false, 0.0f, 0.0f};
GasChannelFilter ch4Filter = {false, 0.0f, 0.0f};
bool coFault = false;
bool methaneFault = false;
bool gasSensorsValid = false;
bool mqPreheatComplete = false;

// Ultrasonic Sensor States
UltrasonicSensor water1State = {-1.0f, -1.0f, {0}, 0, 0, 0, US_ERR_TIMEOUT, false, 0, 0};
UltrasonicSensor water2State = {-1.0f, -1.0f, {0}, 0, 0, 0, US_ERR_TIMEOUT, false, 0, 0};
bool waterSensorsValid = false;

// IMU Readings & Identity
float accelX = 0.0f, accelY = 0.0f, accelZ = 0.0f;
float gyroX = 0.0f, gyroY = 0.0f, gyroZ = 0.0f;
float accelMagnitude = 0.0f;
float gyroMagnitude = 0.0f;
float mpuTemperature = 0.0f;

bool mpuOnline = false;
uint8_t mpuDetectedAddress = 0x68;
uint8_t mpuWhoAmI = 0x00;
ImuDriverMode imuDriverMode = IMU_NONE;
String imuChipName = ENABLE_MPU6050_SENSOR ? "OFFLINE" : "DISABLED";
uint8_t mpuReadFailStreak = 0;

// RFID Health & Worker Presence
bool rfidOnline = false;
byte rfidVersion = 0x00;
String workerUID = "NONE";
bool workerPresent = false;
String lastScannedUid = "";
String rfidAuthState = "IDLE"; // IDLE, CHECKING, APPROVED, DENIED, OFFLINE_PENDING
String rfidWorkerName = "";
unsigned long lastRfidScanMs = 0;
unsigned long lastRfidRetryMs = 0;

// Thread-safe pending RFID result from Core 0 -> Core 1
volatile bool pendingRfidResultReady = false;
volatile bool pendingRfidAuthorized = false;
char pendingRfidUid[32] = "";
char pendingRfidName[64] = "";
char pendingRfidStatusText[32] = "";

// Emergency & Fall States
bool fallDetected = false;
bool manualEmergencyActive = false;
FallState currentFallState = FALL_IDLE;
unsigned long impactTimestamp = 0;

// Hysteresis & Recovery Latches
bool coWarnLatched = false;
bool coDangerLatched = false;
bool coCritLatched = false;
bool ch4WarnLatched = false;
bool ch4DangerLatched = false;
bool ch4CritLatched = false;
bool w1WarnLatched = false;
bool w1DangerLatched = false;
bool w1CritLatched = false;
bool w2WarnLatched = false;
bool w2DangerLatched = false;
bool w2CritLatched = false;

unsigned long coWarnClearSinceMs = 0;
unsigned long coDangerClearSinceMs = 0;
unsigned long coCritClearSinceMs = 0;
unsigned long ch4WarnClearSinceMs = 0;
unsigned long ch4DangerClearSinceMs = 0;
unsigned long ch4CritClearSinceMs = 0;
unsigned long w1WarnClearSinceMs = 0;
unsigned long w1DangerClearSinceMs = 0;
unsigned long w1CritClearSinceMs = 0;
unsigned long w2WarnClearSinceMs = 0;
unsigned long w2DangerClearSinceMs = 0;
unsigned long w2CritClearSinceMs = 0;
unsigned long lastDangerTriggerMs = 0;

// Evaluated Safety Flags & Actuator States
bool gasDanger = false;
bool gasWarning = false;
bool gasCritical = false;
bool waterDanger = false;
bool waterWarning = false;
bool waterCritical = false;
bool criticalEmergency = false;
bool sensorFault = false;
bool buzzerOn = false;
bool fanOn = false;
unsigned long lastRelayOnMs = 0;
SafetyTier currentSafetyTier = TIER_SAFE;
String ledState = SAFE_LED_GREEN ? "GREEN" : "BLUE";
String systemStatus = "SAFE";
String statusReason = "Booting hardware sensors";

// Manual Serial Test Overrides (Optional testing only; safety DANGER/CRITICAL overrides off states)
bool manualFanTest = false;
ManualBuzzerOverride manualBuzzerTest = BUZ_AUTO;

// Non-blocking Cycle Timing Markers
unsigned long lastSampleTime = 0;
unsigned long lastTelemetryTime = 0;
unsigned long lastMpuSampleTime = 0;
unsigned long lastMpuRetryTime = 0;
unsigned long ultrasonic2DueTime = 0;
bool waitingForUltrasonic2 = false;
bool pendingTelemetryEmit = false;
unsigned long lastUrgentEnqueueTime = 0;

// Serial Non-Blocking Command Buffer
char serialCmdBuf[128];
uint8_t serialCmdLen = 0;
unsigned long lastSerialCharMs = 0;

// Thread-Safe Offline Queue & Network Telemetry (Shared between Core 1 and Core 0)
SemaphoreHandle_t netMutex = nullptr;
TelemetryPacket telemetryQueue[OFFLINE_QUEUE_CAPACITY];
int tqHead = 0;
int tqTail = 0;
int tqCount = 0;

RfidScanPacket rfidQueue[RFID_QUEUE_CAPACITY];
int rqHead = 0;
int rqTail = 0;
int rqCount = 0;

char activeWifiSsid[64] = WIFI_SSID;
char activeWifiPass[64] = WIFI_PASSWORD;
char activeWifiSource[24] = "wifi_secrets.h";
volatile bool wifiForceReconnect = false;
volatile bool netWifiConnected = false;
volatile int netWifiRssi = 0;
volatile int netLastHttpCode = 0;
volatile int netLastFailHttpCode = 0;
volatile bool netBackendOk = false;
volatile bool netDnsOk = false;
volatile unsigned long netTotalUploaded = 0;
volatile unsigned long netTotalFailed = 0;
volatile unsigned long netLastFailMs = 0;
char netLastUploadError[96] = "";
volatile uint8_t lastWifiDiscReason = 0;
volatile bool wifiDiscEventPending = false;
bool i2cBusReady = false;

volatile int diagScanCount = -99;
volatile int diagApFound = 0;
volatile int diagTrimFound = 0;
volatile int diagApCh = 0;
volatile int32_t diagApRssi = -999;
char diagApAuth[20] = "NONE";

// =====================================================================================
// 5. FUNCTION DECLARATIONS
// =====================================================================================
void initRGB();
void setRGBPwm(uint8_t red, uint8_t green, uint8_t blue);
void setRGB(bool red, bool green, bool blue);
void setSafetyLedOutput(SafetyTier tier);
void setFanOutput(bool on, bool bypassDwell = false);
void setBuzzerOutput(bool on);

void initI2CBus(bool forceReinit = false);
void scanI2CBus();
bool i2cWriteByte(uint8_t devAddr, uint8_t regAddr, uint8_t data);
bool i2cReadBytes(uint8_t devAddr, uint8_t regAddr, uint8_t count, uint8_t *dest);
bool initCompatImu6500(uint8_t addr);
bool initializeMPU();
bool readImuSample(float &ax, float &ay, float &az, float &gx, float &gy, float &gz, float &tempC);
void updateMPUMovement();
void resetAllAlarms();

void initializeRFID();
void checkRFID();
void processPendingRfidResult();

float readJsnSr04t(uint8_t trigPin, uint8_t echoPin, unsigned long &outDurationUs, UltrasonicDiagStatus &outDiag);
float computeWaterLevelPct(float distanceCm);
void updateUltrasonicSensor(UltrasonicSensor &sensor, uint8_t trigPin, uint8_t echoPin);
const char* getUltrasonicDiagText(UltrasonicDiagStatus diag);

void readGasChannel(uint8_t pin, GasChannelFilter &filter, int &outRaw, int &outMv, int &outSensorMv, uint8_t samples = 12);
void updateHysteresisLatches(unsigned long now);
void evaluateSystemStatus();
void controlOutputs();
void printTelemetryAndJson();
void printHelpMenu();
void printHardwareDiagnostics();

void loadWifiCredentials();
void enqueueTelemetry();
void enqueueRfidScan(const String &uid);
void handleSerialCommands();
void networkTask(void *pvParameters);

void runDiagnosticMPU();
void runDiagnosticUltrasonic();
void runDiagnosticRFID();

// =====================================================================================
// 6. LOW-LEVEL HARDWARE ACTUATOR HELPERS
// =====================================================================================
void initRGB() {
    #if LED_MODE_DISCRETE
    pinMode(LED_RED_PIN, OUTPUT);
    pinMode(LED_YELLOW_PIN, OUTPUT);
    pinMode(LED_BLUE_PIN, OUTPUT);
    digitalWrite(LED_RED_PIN, LED_DISC_OFF);
    digitalWrite(LED_YELLOW_PIN, LED_DISC_OFF);
    digitalWrite(LED_BLUE_PIN, LED_DISC_OFF);
    if (LED_GREEN_PIN >= 0) {
        pinMode(LED_GREEN_PIN, OUTPUT);
        digitalWrite(LED_GREEN_PIN, LED_DISC_OFF);
    }
    digitalWrite(SAFE_LED_GREEN && LED_GREEN_PIN >= 0 ? LED_GREEN_PIN : LED_BLUE_PIN, LED_DISC_ON);
    #else
    pinMode(RGB_RED_PIN, OUTPUT);
    pinMode(RGB_GREEN_PIN, OUTPUT);
    pinMode(RGB_BLUE_PIN, OUTPUT);
    digitalWrite(RGB_RED_PIN, RGB_OFF);
    digitalWrite(RGB_GREEN_PIN, RGB_OFF);
    digitalWrite(RGB_BLUE_PIN, RGB_OFF);

    ledcAttach(RGB_RED_PIN, RGB_PWM_FREQ_HZ, RGB_PWM_RES_BITS);
    ledcAttach(RGB_GREEN_PIN, RGB_PWM_FREQ_HZ, RGB_PWM_RES_BITS);
    ledcAttach(RGB_BLUE_PIN, RGB_PWM_FREQ_HZ, RGB_PWM_RES_BITS);
    setRGBPwm(0, SAFE_LED_GREEN ? 255 : 0, SAFE_LED_GREEN ? 0 : 255);
    #endif
}

void setRGBPwm(uint8_t red, uint8_t green, uint8_t blue) {
    #if !LED_MODE_DISCRETE
    uint8_t rDuty = RGB_COMMON_ANODE ? (uint8_t)(255 - red) : red;
    uint8_t gDuty = RGB_COMMON_ANODE ? (uint8_t)(255 - green) : green;
    uint8_t bDuty = RGB_COMMON_ANODE ? (uint8_t)(255 - blue) : blue;
    ledcWrite(RGB_RED_PIN, rDuty);
    ledcWrite(RGB_GREEN_PIN, gDuty);
    ledcWrite(RGB_BLUE_PIN, bDuty);
    #else
    (void)red; (void)green; (void)blue;
    #endif
}

void setRGB(bool red, bool green, bool blue) {
    setRGBPwm(red ? 255 : 0, green ? 255 : 0, blue ? 255 : 0);
}

void setSafetyLedOutput(SafetyTier tier) {
    #if LED_MODE_DISCRETE
    // Strictly one discrete status LED active at a time
    digitalWrite(LED_RED_PIN, LED_DISC_OFF);
    digitalWrite(LED_YELLOW_PIN, LED_DISC_OFF);
    digitalWrite(LED_BLUE_PIN, LED_DISC_OFF);
    if (LED_GREEN_PIN >= 0) {
        digitalWrite(LED_GREEN_PIN, LED_DISC_OFF);
    }

    if (tier == TIER_CRITICAL || tier == TIER_DANGER) {
        digitalWrite(LED_RED_PIN, LED_DISC_ON);
        ledState = "RED";
    } else if (tier == TIER_CAUTION) {
        digitalWrite(LED_YELLOW_PIN, LED_DISC_ON);
        ledState = "YELLOW";
    } else {
        if (SAFE_LED_GREEN && LED_GREEN_PIN >= 0) {
            digitalWrite(LED_GREEN_PIN, LED_DISC_ON);
            ledState = "GREEN";
        } else {
            digitalWrite(LED_BLUE_PIN, LED_DISC_ON);
            ledState = "BLUE";
        }
    }
    #else
    if (tier == TIER_CRITICAL || tier == TIER_DANGER) {
        setRGBPwm(255, 0, 0);
        ledState = "RED";
    } else if (tier == TIER_CAUTION) {
        setRGBPwm(RGB_YELLOW_RED_PWM, RGB_YELLOW_GREEN_PWM, 0);
        ledState = "YELLOW";
    } else {
        #if SAFE_LED_GREEN
        setRGBPwm(0, 255, 0);
        ledState = "GREEN";
        #else
        setRGBPwm(0, 0, 255);
        ledState = "BLUE";
        #endif
    }
    #endif
}

void setFanOutput(bool on, bool bypassDwell) {
    unsigned long now = millis();
    if (!on && fanOn && !bypassDwell) {
        if (now - lastRelayOnMs < RELAY_MIN_DWELL_MS) {
            return;
        }
    }
    if (fanOn == on) {
        return;
    }
    fanOn = on;
    if (on) {
        lastRelayOnMs = now;
    }
    digitalWrite(RELAY_PIN, on ? RELAY_ACTIVE : RELAY_INACTIVE);
    Serial.print(F("[RELAY GPIO "));
    Serial.print(RELAY_PIN);
    Serial.print(F("] FAN -> "));
    Serial.println(on ? F("ON") : F("OFF"));
}

void setBuzzerOutput(bool on) {
    if (buzzerOn == on) {
        return;
    }
    buzzerOn = on;
    digitalWrite(BUZZER_PIN, on ? BUZZER_ON : BUZZER_OFF);
    Serial.print(F("[BUZZER GPIO "));
    Serial.print(BUZZER_PIN);
    Serial.print(F("] -> "));
    Serial.println(on ? F("ON") : F("OFF"));
}

static inline float safeFloat(float v, float fallback = 0.0f) {
    return isfinite(v) ? v : fallback;
}

// =====================================================================================
// 7. SETUP FUNCTION
// =====================================================================================
void setup() {
    Serial.begin(115200);
    delay(1000);

    Serial.println();
    Serial.println(F("===================================================="));
    Serial.println(F("       SEWERGUARD ESP32 - FIRMWARE v" FIRMWARE_VERSION));
    Serial.println(F(" Intelligent Confined-Space Worker Safety System   "));
    Serial.println(F("===================================================="));

    // Configure Output Pins First into Safe Initial State
    // Pre-write inactive levels BEFORE pinMode(OUTPUT) to prevent active-LOW relay boot glitch.
    digitalWrite(BUZZER_PIN, BUZZER_OFF);
    digitalWrite(RELAY_PIN, RELAY_INACTIVE);
    pinMode(BUZZER_PIN, OUTPUT);
    pinMode(RELAY_PIN, OUTPUT);
    digitalWrite(BUZZER_PIN, BUZZER_OFF);
    digitalWrite(RELAY_PIN, RELAY_INACTIVE);
    buzzerOn = false;
    fanOn = false;
    initRGB();

    if (EMERGENCY_BTN_PIN >= 0) {
        pinMode(EMERGENCY_BTN_PIN, INPUT_PULLUP);
    }

    // Configure Analog Gas Inputs (ADC1 - Wi-Fi compatible)
    pinMode(MQ7_PIN, INPUT);
    pinMode(MQ4_PIN, INPUT);
    analogReadResolution(12);
    analogSetPinAttenuation(MQ7_PIN, ADC_11db);
    analogSetPinAttenuation(MQ4_PIN, ADC_11db);

    // Configure Ultrasonic Pins
    pinMode(WATER1_TRIG, OUTPUT);
    pinMode(WATER1_ECHO, INPUT);
    digitalWrite(WATER1_TRIG, LOW);

    #if ENABLE_WATER2_SENSOR
    pinMode(WATER2_TRIG, OUTPUT);
    pinMode(WATER2_ECHO, INPUT);
    digitalWrite(WATER2_TRIG, LOW);
    #endif

    // Diagnostic Modes
    #if FIRMWARE_MODE == 1
    Serial.println(F(">>> DIAGNOSTIC MODE 1: STANDALONE IMU (MPU6050/MPU6500) TEST <<<"));
    scanI2CBus();
    initializeMPU();
    return;
    #elif FIRMWARE_MODE == 2
    Serial.println(F(">>> DIAGNOSTIC MODE 2: STANDALONE JSN-SR04T ULTRASONIC TEST <<<"));
    return;
    #elif FIRMWARE_MODE == 3
    Serial.println(F(">>> DIAGNOSTIC MODE 3: STANDALONE MFRC522 RFID TEST <<<"));
    initializeRFID();
    return;
    #endif

    // Print Verified Pin Map
    Serial.println(F("SEWERGUARD READY - HARDWARE PIN MAP:"));
    #if LED_MODE_DISCRETE
    Serial.print(F("  Status LEDs (Discrete ")); Serial.print(LED_DISCRETE_ACTIVE_HIGH ? F("Active HIGH") : F("Active LOW"));
    Serial.print(F("): RED=")); Serial.print(LED_RED_PIN);
    Serial.print(F(" YELLOW=")); Serial.print(LED_YELLOW_PIN);
    Serial.print(F(" BLUE=")); Serial.println(LED_BLUE_PIN);
    #else
    Serial.print(F("  RGB LED (")); Serial.print(RGB_COMMON_ANODE ? F("Common Anode") : F("Common Cathode"));
    Serial.print(F("): R=")); Serial.print(RGB_RED_PIN);
    Serial.print(F(" G=")); Serial.print(RGB_GREEN_PIN);
    Serial.print(F(" B=")); Serial.println(RGB_BLUE_PIN);
    #endif
    Serial.print(F("  SAFE Indicator : ")); Serial.println(SAFE_LED_GREEN ? F("GREEN") : F("BLUE (No green LED fitted)"));
    Serial.print(F("  Relay (")); Serial.print(RELAY_ACTIVE_LOW ? F("Active LOW") : F("Active HIGH"));
    Serial.print(F(") : GPIO ")); Serial.println(RELAY_PIN);
    Serial.println(F("  FAN SAFETY NOTE: Standard 12V DC fan is NOT certified for explosive methane zones."));
    Serial.print(F("  Buzzer         : GPIO ")); Serial.println(BUZZER_PIN);
    Serial.print(F("  MQ-7 / MQ-4    : GPIO ")); Serial.print(MQ7_PIN); Serial.print(F(" / GPIO ")); Serial.println(MQ4_PIN);
    Serial.print(F("  MQ Calibration : ")); Serial.print(MQ_CALIBRATED ? F("CALIBRATED") : F("UNCALIBRATED (Raw ADC)"));
    Serial.print(F(" | Preheat=")); Serial.print(MQ_PREHEAT_WARMUP_MS / 1000UL); Serial.println(F("s"));
    Serial.print(F("  Water 1        : TRIG ")); Serial.print(WATER1_TRIG); Serial.print(F(" / ECHO ")); Serial.println(WATER1_ECHO);
    #if ENABLE_WATER2_SENSOR
    Serial.print(F("  Water 2        : TRIG ")); Serial.print(WATER2_TRIG); Serial.print(F(" / ECHO ")); Serial.println(WATER2_ECHO);
    #else
    Serial.println(F("  Water 2        : DISABLED in wifi_config.h"));
    #endif
    Serial.print(F("  Water Cal      : Empty=")); Serial.print(WATER_EMPTY_DISTANCE_CM, 0);
    Serial.print(F("cm | Depth=")); Serial.print(WATER_TANK_DEPTH_CM, 0); Serial.println(F("cm"));
    Serial.print(F("  RFID MFRC522   : SS=")); Serial.print(RFID_SS);
    Serial.print(F(" RST=")); Serial.print(RFID_RST);
    Serial.print(F(" SCK=")); Serial.print(RFID_SCK);
    Serial.print(F(" MISO=")); Serial.print(RFID_MISO);
    Serial.print(F(" MOSI=")); Serial.println(RFID_MOSI);

    // Initialize Sensors
    #if ENABLE_MPU6050_SENSOR
    Serial.println(F("[SYSTEM] Initializing I2C & IMU Motion Sensor..."));
    scanI2CBus();
    initializeMPU();
    #else
    mpuOnline = false;
    imuChipName = "DISABLED";
    #endif

    Serial.println(F("[SYSTEM] Initializing MFRC522 RFID Reader..."));
    initializeRFID();

    Serial.println(F("[SYSTEM] Probing JSN-SR04T Ultrasonic Sensor 1..."));
    updateUltrasonicSensor(water1State, WATER1_TRIG, WATER1_ECHO);

    #if ENABLE_WATER2_SENSOR
    delay(ULTRASONIC_SPACING_MS);
    Serial.println(F("[SYSTEM] Probing JSN-SR04T Ultrasonic Sensor 2..."));
    updateUltrasonicSensor(water2State, WATER2_TRIG, WATER2_ECHO);
    #else
    water2State.isOnline = false;
    water2State.distanceCm = -1.0f;
    water2State.waterLevelPct = -1.0f;
    water2State.lastDiag = US_DISABLED;
    #endif

    // Initial Gas & Safety Evaluation Immediately After Boot
    readGasChannel(MQ7_PIN, coFilter, coRaw, coMv, coSensorMv, 12);
    readGasChannel(MQ4_PIN, ch4Filter, methaneRaw, methaneMv, methaneSensorMv, 12);
    evaluateSystemStatus();
    controlOutputs();
    printHardwareDiagnostics();

    // Start Wi-Fi & HTTPS Cloud Sync Task on Core 0
    // Core 1 continues real-time local safety monitoring even if Wi-Fi fails.
    loadWifiCredentials();
    netMutex = xSemaphoreCreateMutex();
    if (netMutex != nullptr) {
        xTaskCreatePinnedToCore(
            networkTask,
            "SewerNetTask",
            16384,
            nullptr,
            1,
            nullptr,
            0
        );
        Serial.print(F("[CLOUD] Network sync started on Core 0 -> "));
        Serial.print(F(BACKEND_BASE_URL));
        Serial.println(F(TELEMETRY_ENDPOINT));
    } else {
        Serial.println(F("[CLOUD] ERROR: Mutex creation failed; running local-only."));
    }

    printHelpMenu();
}

// =====================================================================================
// 8. MAIN EXECUTION LOOP (CORE 1 - AUTOMATIC LOCAL SAFETY CONTROL)
// =====================================================================================
void loop() {
    #if FIRMWARE_MODE == 1
    runDiagnosticMPU();
    return;
    #elif FIRMWARE_MODE == 2
    runDiagnosticUltrasonic();
    return;
    #elif FIRMWARE_MODE == 3
    runDiagnosticRFID();
    return;
    #endif

    unsigned long currentMillis = millis();

    // 1. Non-blocking Serial Monitor Input Handler & Async RFID Auth Result Handler
    handleSerialCommands();
    processPendingRfidResult();

    // 2. Optional Physical Emergency Pushbutton (Active-LOW if wired)
    if (EMERGENCY_BTN_PIN >= 0 && digitalRead(EMERGENCY_BTN_PIN) == LOW) {
        if (!manualEmergencyActive) {
            manualEmergencyActive = true;
            Serial.println(F("[EMERGENCY] Physical SOS button pressed! Triggering CRITICAL."));
            evaluateSystemStatus();
            controlOutputs();
            enqueueTelemetry();
        }
    }

    // 3. Optional RFID Presence Timeout
    #if RFID_PRESENCE_TIMEOUT_MS > 0
    if (workerPresent && (currentMillis - lastRfidScanMs >= RFID_PRESENCE_TIMEOUT_MS)) {
        workerPresent = false;
        workerUID = "NONE";
        rfidAuthState = "IDLE";
        Serial.println(F("[RFID] Worker presence session timed out -> NONE."));
    }
    #endif

    // 4. High-Frequency IMU Movement & Fall Sampling (20 Hz / 50 ms)
    #if ENABLE_MPU6050_SENSOR
    if (currentMillis - lastMpuSampleTime >= FAST_MPU_INTERVAL_MS) {
        lastMpuSampleTime = currentMillis;
        bool prevFall = fallDetected;
        updateMPUMovement();
        if (!prevFall && fallDetected) {
            evaluateSystemStatus();
            controlOutputs();
            if (currentMillis - lastUrgentEnqueueTime >= URGENT_ENQUEUE_MIN_MS) {
                lastUrgentEnqueueTime = currentMillis;
                enqueueTelemetry();
            }
        }
    }

    if (!mpuOnline && (currentMillis - lastMpuRetryTime >= SENSOR_RETRY_INTERVAL)) {
        lastMpuRetryTime = currentMillis;
        initializeMPU();
    }
    #endif

    // 5. Continuous RFID Polling + Auto Re-Probe if Offline
    if (!rfidOnline && (currentMillis - lastRfidRetryMs >= SENSOR_RETRY_INTERVAL)) {
        lastRfidRetryMs = currentMillis;
        initializeRFID();
    }
    checkRFID();

    // 6. Phase A of Non-Blocking Sensor Cycle (Every SENSOR_SAMPLE_MS = 500 ms)
    if (!waitingForUltrasonic2 && (currentMillis - lastSampleTime >= SENSOR_SAMPLE_MS)) {
        lastSampleTime = currentMillis;

        readGasChannel(MQ7_PIN, coFilter, coRaw, coMv, coSensorMv, 12);
        readGasChannel(MQ4_PIN, ch4Filter, methaneRaw, methaneMv, methaneSensorMv, 12);
        updateUltrasonicSensor(water1State, WATER1_TRIG, WATER1_ECHO);

        if (currentMillis - lastTelemetryTime >= TELEMETRY_INTERVAL_MS) {
            lastTelemetryTime = currentMillis;
            pendingTelemetryEmit = true;
        }

        #if ENABLE_WATER2_SENSOR
        ultrasonic2DueTime = currentMillis + ULTRASONIC_SPACING_MS;
        waitingForUltrasonic2 = true;
        #else
        SafetyTier prevTier = currentSafetyTier;
        evaluateSystemStatus();
        controlOutputs();
        if (pendingTelemetryEmit || (currentSafetyTier != prevTier)) {
            pendingTelemetryEmit = false;
            if (currentSafetyTier >= TIER_DANGER && prevTier < TIER_DANGER) {
                lastUrgentEnqueueTime = currentMillis;
            }
            printTelemetryAndJson();
            enqueueTelemetry();
        }
        #endif
    }

    // 7. Phase B (120 ms later): Ultrasonic #2 + Safety Evaluation + Cloud Queue
    #if ENABLE_WATER2_SENSOR
    if (waitingForUltrasonic2 && ((long)(currentMillis - ultrasonic2DueTime) >= 0)) {
        waitingForUltrasonic2 = false;

        updateUltrasonicSensor(water2State, WATER2_TRIG, WATER2_ECHO);

        SafetyTier prevTier = currentSafetyTier;
        evaluateSystemStatus();
        controlOutputs();

        if (pendingTelemetryEmit || (currentSafetyTier != prevTier)) {
            pendingTelemetryEmit = false;
            if (currentSafetyTier >= TIER_DANGER && prevTier < TIER_DANGER) {
                lastUrgentEnqueueTime = currentMillis;
            }
            printTelemetryAndJson();
            enqueueTelemetry();
        }
    }
    #endif
}

// =====================================================================================
// 9. NON-BLOCKING SERIAL MONITOR COMMANDS & WI-FI CREDENTIALS
// =====================================================================================
void printHelpMenu() {
    Serial.println(F("===================================================="));
    Serial.println(F("AUTOMATIC MODE ACTIVE. Optional Serial Commands:"));
    Serial.println(F("  1                  = FAN ON TEST"));
    Serial.println(F("  0                  = AUTOMATIC MODE"));
    Serial.println(F("  b                  = BUZZER ON"));
    Serial.println(F("  n                  = BUZZER OFF (safety overrides on DANGER)"));
    Serial.println(F("  r                  = RESET FALL / SOS ALARMS"));
    Serial.println(F("  c                  = CLEAR ACTIVE RFID WORKER"));
    Serial.println(F("  status             = PRINT WI-FI, CLOUD & SENSOR STATUS"));
    Serial.println(F("  diag               = PRINT PIN & HARDWARE BUS DIAGNOSTICS"));
    Serial.println(F("  wifi:SSID,PASSWORD = SAVE WI-FI CREDENTIALS TO NVS"));
    Serial.println(F("  wifi:reset         = CLEAR NVS WI-FI & USE wifi_secrets.h"));
    Serial.println(F("  help               = SHOW THIS COMMAND LIST"));
    Serial.println(F("===================================================="));
}

static uint32_t fnv1a32(const char *s1, const char *s2) {
    uint32_t h = 2166136261UL;
    for (const char *p = s1; p && *p; ++p) {
        h ^= (uint8_t)(*p);
        h *= 16777619UL;
    }
    h ^= 0xFFU;
    h *= 16777619UL;
    for (const char *p = s2; p && *p; ++p) {
        h ^= (uint8_t)(*p);
        h *= 16777619UL;
    }
    return h;
}

void loadWifiCredentials() {
    bool hasHeaderCreds = (strcmp(WIFI_SSID, "YOUR_WIFI_SSID") != 0 && strlen(WIFI_SSID) > 0);
    uint32_t hdrHash = fnv1a32(WIFI_SSID, WIFI_PASSWORD);

    wifiPrefs.begin("sewerguard", false);
    uint32_t storedHdrHash = wifiPrefs.getULong("hdr_hash", 0);
    bool hasManualOverride = wifiPrefs.getBool("override", false);
    String savedSsid = wifiPrefs.getString("ssid", "");
    String savedPass = wifiPrefs.getString("pass", "");

    if (hasHeaderCreds && storedHdrHash != hdrHash) {
        // Compiled wifi_secrets.h changed -> prevent stale NVS credentials from overriding it
        wifiPrefs.putULong("hdr_hash", hdrHash);
        wifiPrefs.putBool("override", false);
        wifiPrefs.remove("ssid");
        wifiPrefs.remove("pass");
        hasManualOverride = false;
        Serial.println(F("[WIFI] Updated firmware credentials detected -> cleared stale NVS Wi-Fi cache."));
    }
    wifiPrefs.end();

    if (hasManualOverride && savedSsid.length() > 0) {
        strncpy(activeWifiSsid, savedSsid.c_str(), sizeof(activeWifiSsid) - 1);
        activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
        strncpy(activeWifiPass, savedPass.c_str(), sizeof(activeWifiPass) - 1);
        activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
        strncpy(activeWifiSource, "NVS override", sizeof(activeWifiSource) - 1);
        Serial.print(F("[WIFI] Loaded NVS override SSID: "));
        Serial.println(activeWifiSsid);
        return;
    }

    if (hasHeaderCreds) {
        strncpy(activeWifiSsid, WIFI_SSID, sizeof(activeWifiSsid) - 1);
        activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
        strncpy(activeWifiPass, WIFI_PASSWORD, sizeof(activeWifiPass) - 1);
        activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
        strncpy(activeWifiSource, "wifi_secrets.h", sizeof(activeWifiSource) - 1);
        Serial.print(F("[WIFI] Loaded wifi_secrets.h SSID: "));
        Serial.print(activeWifiSsid);
        Serial.print(F(" (pw_len="));
        Serial.print(strlen(activeWifiPass));
        Serial.println(F(")"));
        return;
    }

    if (savedSsid.length() > 0) {
        strncpy(activeWifiSsid, savedSsid.c_str(), sizeof(activeWifiSsid) - 1);
        activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
        strncpy(activeWifiPass, savedPass.c_str(), sizeof(activeWifiPass) - 1);
        activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
        strncpy(activeWifiSource, "NVS fallback", sizeof(activeWifiSource) - 1);
        Serial.print(F("[WIFI] Loaded NVS fallback SSID: "));
        Serial.println(activeWifiSsid);
    }
}

void printHardwareDiagnostics() {
    Serial.println(F("------------ HARDWARE BUS DIAGNOSTICS ------------"));
    Serial.print(F("Water1 (16/17) : Idle ECHO="));
    Serial.print(digitalRead(WATER1_ECHO) == HIGH ? F("HIGH") : F("LOW"));
    Serial.print(F(" | Online=")); Serial.print(water1State.isOnline ? F("YES") : F("NO"));
    Serial.print(F(" | Pulse=")); Serial.print(water1State.lastPulseUs);
    Serial.print(F("us | ")); Serial.println(getUltrasonicDiagText(water1State.lastDiag));

    #if ENABLE_WATER2_SENSOR
    Serial.print(F("Water2 (25/26) : Idle ECHO="));
    Serial.print(digitalRead(WATER2_ECHO) == HIGH ? F("HIGH") : F("LOW"));
    Serial.print(F(" | Online=")); Serial.print(water2State.isOnline ? F("YES") : F("NO"));
    Serial.print(F(" | Pulse=")); Serial.print(water2State.lastPulseUs);
    Serial.print(F("us | ")); Serial.println(getUltrasonicDiagText(water2State.lastDiag));
    #endif

    Serial.print(F("I2C Bus (33/22): SDA="));
    Serial.print(digitalRead(I2C_SDA_PIN) == HIGH ? F("HIGH") : F("LOW(Check pull-up/wire)"));
    Serial.print(F(" | SCL="));
    Serial.print(digitalRead(I2C_SCL_PIN) == HIGH ? F("HIGH") : F("LOW(Check pull-up/wire)"));
    Serial.print(F(" | IMU=")); Serial.println(mpuOnline ? imuChipName : String("OFFLINE"));

    Serial.print(F("RFID (5/21)    : VersionReg=0x"));
    if (rfidVersion < 0x10) Serial.print("0");
    Serial.print(rfidVersion, HEX);
    Serial.print(F(" | Online=")); Serial.println(rfidOnline ? F("YES") : F("NO"));

    Serial.print(F("Gas ADC (34/35): CO=")); Serial.print(coRaw);
    Serial.print(F(" (")); Serial.print(coMv);
    Serial.print(F("mV) | CH4=")); Serial.print(methaneRaw);
    Serial.print(F(" (")); Serial.print(methaneMv); Serial.println(F("mV)"));
    Serial.println(F("--------------------------------------------------"));
}

void processSerialCommand(const char *cmdRaw) {
    String cmd = String(cmdRaw);
    cmd.trim();
    if (cmd.length() == 0) return;

    if (cmd == "1") {
        manualFanTest = true;
        Serial.println(F("[TEST] 1 received -> FAN ON TEST active (send '0' for AUTOMATIC MODE)"));
        controlOutputs();
        enqueueTelemetry();
    } else if (cmd == "0" || cmd.equalsIgnoreCase("auto")) {
        manualFanTest = false;
        manualBuzzerTest = BUZ_AUTO;
        Serial.println(F("[MODE] 0 received -> AUTOMATIC SENSOR-BASED CONTROL ENABLED"));
        evaluateSystemStatus();
        controlOutputs();
        enqueueTelemetry();
    } else if (cmd.equalsIgnoreCase("b")) {
        manualBuzzerTest = BUZ_TEST_ON;
        Serial.println(F("[TEST] b received -> BUZZER ON TEST active (send '0' for AUTOMATIC MODE)"));
        controlOutputs();
        enqueueTelemetry();
    } else if (cmd.equalsIgnoreCase("n")) {
        if (systemStatus == "DANGER") {
            Serial.println(F("[SAFETY] DANGER condition active: buzzer remains ON for emergency protection! Resolve hazard or press 'r' if fall/SOS."));
        } else {
            manualBuzzerTest = BUZ_TEST_OFF;
            Serial.println(F("[TEST] n received -> BUZZER OFF (automatic danger protection remains active)"));
            controlOutputs();
            enqueueTelemetry();
        }
    } else if (cmd.equalsIgnoreCase("r") || cmd.equalsIgnoreCase("reset")) {
        resetAllAlarms();
    } else if (cmd.equalsIgnoreCase("c") || cmd.equalsIgnoreCase("checkout")) {
        workerPresent = false;
        workerUID = "NONE";
        rfidAuthState = "IDLE";
        rfidWorkerName = "";
        Serial.println(F("[RFID] Worker checkout cleared -> worker_present=false, worker_uid=NONE"));
        enqueueTelemetry();
    } else if (cmd.equalsIgnoreCase("help") || cmd == "?") {
        printHelpMenu();
    } else if (cmd.equalsIgnoreCase("diag")) {
        printHardwareDiagnostics();
    } else if (cmd.equalsIgnoreCase("status")) {
        int qDepth = 0;
        if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
            qDepth = tqCount;
            xSemaphoreGive(netMutex);
        }
        const char *tierText = (currentSafetyTier == TIER_CRITICAL) ? "CRITICAL" :
                               (currentSafetyTier == TIER_DANGER)   ? "DANGER" :
                               (currentSafetyTier == TIER_CAUTION)  ? "CAUTION" : "SAFE";
        Serial.println(F("----------- CLOUD & HARDWARE STATUS -----------"));
        Serial.print(F("Device ID     : ")); Serial.println(F(DEVICE_ID));
        Serial.print(F("Control Mode  : "));
        Serial.println((manualFanTest || manualBuzzerTest != BUZ_AUTO) ? F("AUTO + MANUAL TEST OVERRIDE") : F("FULL AUTOMATIC"));
        Serial.print(F("Safety Status : ")); Serial.print(tierText);
        Serial.print(F(" | LED=")); Serial.print(ledState);
        Serial.print(F(" | Reason: ")); Serial.println(statusReason);
        Serial.print(F("Sensors Valid : Gas=")); Serial.print(gasSensorsValid ? F("YES") : F("NO"));
        Serial.print(F(" Water=")); Serial.print(waterSensorsValid ? F("YES") : F("NO"));
        Serial.print(F(" IMU=")); Serial.print(mpuOnline ? F("YES") : F("NO"));
        Serial.print(F(" RFID=")); Serial.println(rfidOnline ? F("YES") : F("NO"));
        Serial.print(F("MQ Cal/Warmup : ")); Serial.print(MQ_CALIBRATED ? F("CALIBRATED") : F("UNCALIBRATED"));
        Serial.print(F(" | Preheat=")); Serial.println(mqPreheatComplete ? F("COMPLETE") : F("PREHEATING"));
        Serial.print(F("Thresholds    : CO Warn=")); Serial.print(CO_WARNING_RAW);
        Serial.print(F(" Danger=")); Serial.print(CO_DANGER_RAW);
        Serial.print(F(" Crit=")); Serial.print(CO_CRITICAL_RAW);
        Serial.print(F(" | CH4 Warn=")); Serial.print(METHANE_WARNING_RAW);
        Serial.print(F(" Danger=")); Serial.print(METHANE_DANGER_RAW);
        Serial.print(F(" Crit=")); Serial.print(METHANE_CRITICAL_RAW);
        Serial.print(F(" | Water Warn>=")); Serial.print(WATER_CAUTION_PCT, 0);
        Serial.print(F("% Danger>=")); Serial.print(WATER_DANGER_PCT, 0);
        Serial.print(F("% Crit>=")); Serial.print(WATER_CRITICAL_PCT, 0); Serial.println(F("%"));
        Serial.print(F("Wi-Fi SSID    : ")); Serial.print(activeWifiSsid);
        Serial.print(F(" (src=")); Serial.print(activeWifiSource); Serial.println(F(")"));
        Serial.print(F("Wi-Fi Link    : ")); Serial.println(netWifiConnected ? F("CONNECTED") : F("DISCONNECTED"));
        if (netWifiConnected) {
            Serial.print(F("IP Address    : ")); Serial.println(WiFi.localIP());
            Serial.print(F("RSSI          : ")); Serial.print(netWifiRssi); Serial.println(F(" dBm"));
        } else if (lastWifiDiscReason != 0) {
            Serial.print(F("Last DiscCode : ")); Serial.print((int)lastWifiDiscReason);
            Serial.print(F(" (")); Serial.print(WiFi.STA.disconnectReasonName((wifi_err_reason_t)lastWifiDiscReason));
            Serial.println(F(")"));
        }
        Serial.print(F("Backend URL   : ")); Serial.println(F(BACKEND_BASE_URL TELEMETRY_ENDPOINT));
        Serial.print(F("Last HTTP Code: ")); Serial.println(netLastHttpCode);
        Serial.print(F("Queue Pending : ")); Serial.print(qDepth); Serial.print(F("/")); Serial.println(OFFLINE_QUEUE_CAPACITY);
        Serial.print(F("Uploaded / Err: ")); Serial.print(netTotalUploaded); Serial.print(F(" / ")); Serial.println(netTotalFailed);
        Serial.println(F("-----------------------------------------------"));
    } else if (cmd.equalsIgnoreCase("wifi:reset") || cmd.equalsIgnoreCase("wifi:clear")) {
        wifiPrefs.begin("sewerguard", false);
        wifiPrefs.clear();
        wifiPrefs.end();
        WiFi.eraseAP();
        if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
            loadWifiCredentials();
            wifiForceReconnect = true;
            xSemaphoreGive(netMutex);
        }
        Serial.println(F("[WIFI] Cleared NVS Wi-Fi cache; reconnecting with wifi_secrets.h."));
    } else if (cmd.startsWith("wifi:") || cmd.startsWith("WIFI:")) {
        String body = cmd.substring(5);
        int commaIdx = body.indexOf(',');
        if (commaIdx <= 0) {
            Serial.println(F("[WIFI] Invalid format. Use: wifi:SSID,PASSWORD (or wifi:reset)"));
            return;
        }
        String newSsid = body.substring(0, commaIdx);
        String newPass = body.substring(commaIdx + 1);
        newSsid.trim();
        newPass.trim();

        uint32_t hdrHash = fnv1a32(WIFI_SSID, WIFI_PASSWORD);
        wifiPrefs.begin("sewerguard", false);
        wifiPrefs.putULong("hdr_hash", hdrHash);
        wifiPrefs.putBool("override", true);
        wifiPrefs.putString("ssid", newSsid);
        wifiPrefs.putString("pass", newPass);
        wifiPrefs.end();

        if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
            strncpy(activeWifiSsid, newSsid.c_str(), sizeof(activeWifiSsid) - 1);
            activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
            strncpy(activeWifiPass, newPass.c_str(), sizeof(activeWifiPass) - 1);
            activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
            strncpy(activeWifiSource, "NVS override", sizeof(activeWifiSource) - 1);
            wifiForceReconnect = true;
            xSemaphoreGive(netMutex);
        }
        Serial.print(F("[WIFI] Saved credentials to NVS and reconnecting -> SSID: "));
        Serial.println(newSsid);
    } else {
        Serial.print(F("[CMD] Unknown command: '"));
        Serial.print(cmd);
        Serial.println(F("'. Type 'help' for valid commands."));
    }
}

void handleSerialCommands() {
    while (Serial.available() > 0) {
        char ch = (char)Serial.read();
        lastSerialCharMs = millis();

        if (ch == '\n' || ch == '\r') {
            if (serialCmdLen > 0) {
                serialCmdBuf[serialCmdLen] = '\0';
                processSerialCommand(serialCmdBuf);
                serialCmdLen = 0;
            }
        } else if (ch == '\b' || ch == 0x7F) {
            if (serialCmdLen > 0) {
                serialCmdLen--;
            }
        } else if ((unsigned char)ch >= 0x20 && serialCmdLen < sizeof(serialCmdBuf) - 1) {
            serialCmdBuf[serialCmdLen++] = ch;
        }
    }

    // Also support raw serial terminals sending single-key commands without Enter
    if (serialCmdLen == 1) {
        char c0 = serialCmdBuf[0];
        bool isSingleKey = (c0 == '1' || c0 == '0' || c0 == 'b' || c0 == 'B' ||
                            c0 == 'n' || c0 == 'N' || c0 == 'r' || c0 == 'R' ||
                            c0 == 'c' || c0 == 'C' || c0 == '?');
        if (isSingleKey && (millis() - lastSerialCharMs >= 150)) {
            serialCmdBuf[1] = '\0';
            processSerialCommand(serialCmdBuf);
            serialCmdLen = 0;
        }
    }
}

// =====================================================================================
// 10. I2C HELPERS & IMU (MPU6050 / MPU6500) DRIVER
// =====================================================================================
bool i2cWriteByte(uint8_t devAddr, uint8_t regAddr, uint8_t data) {
    Wire.beginTransmission(devAddr);
    Wire.write(regAddr);
    Wire.write(data);
    return (Wire.endTransmission() == 0);
}

bool i2cReadBytes(uint8_t devAddr, uint8_t regAddr, uint8_t count, uint8_t *dest) {
    Wire.beginTransmission(devAddr);
    Wire.write(regAddr);
    if (Wire.endTransmission(false) != 0) {
        return false;
    }

    uint8_t received = Wire.requestFrom(devAddr, count);
    if (received != count) {
        return false;
    }

    for (uint8_t i = 0; i < count; i++) {
        dest[i] = Wire.read();
    }
    return true;
}

void initI2CBus(bool forceReinit) {
    if (i2cBusReady && !forceReinit) {
        return;
    }
    if (i2cBusReady && forceReinit) {
        Wire.end();
        delay(10);
        i2cBusReady = false;
    }

    // Attempt 9-clock bus recovery if SDA is held LOW by a wedged slave
    pinMode(I2C_SDA_PIN, INPUT_PULLUP);
    pinMode(I2C_SCL_PIN, OUTPUT_OPEN_DRAIN);
    digitalWrite(I2C_SCL_PIN, HIGH);
    delayMicroseconds(10);
    if (digitalRead(I2C_SDA_PIN) == LOW) {
        for (int i = 0; i < 9; i++) {
            digitalWrite(I2C_SCL_PIN, LOW);
            delayMicroseconds(10);
            digitalWrite(I2C_SCL_PIN, HIGH);
            delayMicroseconds(10);
            if (digitalRead(I2C_SDA_PIN) == HIGH) break;
        }
    }

    if (Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN, 100000)) {
        Wire.setTimeOut(50);
        i2cBusReady = true;
    }
    delay(20);
}

void scanI2CBus() {
    initI2CBus(false);

    Serial.print(F("[I2C] Scanning bus (SDA: GPIO "));
    Serial.print(I2C_SDA_PIN);
    Serial.print(F(", SCL: GPIO "));
    Serial.print(I2C_SCL_PIN);
    Serial.println(F(")..."));

    byte foundCount = 0;
    for (byte addr = 1; addr < 127; addr++) {
        Wire.beginTransmission(addr);
        if (Wire.endTransmission() == 0) {
            Serial.print(F("  -> I2C device at 0x"));
            if (addr < 16) Serial.print("0");
            Serial.println(addr, HEX);
            foundCount++;
        }
    }

    if (foundCount == 0) {
        Serial.println(F("  [!] No I2C devices found (Check VCC 3.3V/5V, GND, SDA=GPIO 33, SCL=GPIO 22)."));
    }
}

bool initCompatImu6500(uint8_t addr) {
    if (!i2cWriteByte(addr, IMU_REG_PWR_MGMT_1, 0x80)) {
        return false;
    }

    uint8_t pwrVal = 0x80;
    unsigned long resetStart = millis();
    while (millis() - resetStart < 100) {
        delay(5);
        if (i2cReadBytes(addr, IMU_REG_PWR_MGMT_1, 1, &pwrVal) && (pwrVal & 0x80) == 0) {
            break;
        }
    }

    if (!i2cWriteByte(addr, IMU_REG_PWR_MGMT_1, 0x01)) return false;
    delay(20);

    if (!i2cWriteByte(addr, IMU_REG_PWR_MGMT_2, 0x00)) return false;
    if (!i2cWriteByte(addr, IMU_REG_SMPLRT_DIV, 0x04)) return false;
    if (!i2cWriteByte(addr, IMU_REG_CONFIG, 0x04)) return false;
    if (!i2cWriteByte(addr, IMU_REG_GYRO_CONFIG, 0x08)) return false;
    if (!i2cWriteByte(addr, IMU_REG_ACCEL_CONFIG, 0x10)) return false;
    delay(20);

    uint8_t chkPwr = 0, chkGyro = 0, chkAccel = 0;
    if (!i2cReadBytes(addr, IMU_REG_PWR_MGMT_1, 1, &chkPwr) ||
        !i2cReadBytes(addr, IMU_REG_GYRO_CONFIG, 1, &chkGyro) ||
        !i2cReadBytes(addr, IMU_REG_ACCEL_CONFIG, 1, &chkAccel)) {
        return false;
    }

    if ((chkPwr & 0x40) != 0 || (chkGyro & 0x18) != 0x08 || (chkAccel & 0x18) != 0x10) {
        return false;
    }

    return true;
}

bool initializeMPU() {
    initI2CBus(false);

    Wire.beginTransmission(0x68);
    bool foundAt68 = (Wire.endTransmission() == 0);

    Wire.beginTransmission(0x69);
    bool foundAt69 = (Wire.endTransmission() == 0);

    if (foundAt68) {
        mpuDetectedAddress = 0x68;
    } else if (foundAt69) {
        mpuDetectedAddress = 0x69;
    } else {
        mpuOnline = false;
        imuDriverMode = IMU_NONE;
        imuChipName = "OFFLINE";
        return false;
    }

    if (!i2cReadBytes(mpuDetectedAddress, IMU_REG_WHO_AM_I, 1, &mpuWhoAmI)) {
        mpuOnline = false;
        imuDriverMode = IMU_NONE;
        imuChipName = "OFFLINE";
        return false;
    }

    if (mpuWhoAmI == 0x68) {
        i2cWriteByte(mpuDetectedAddress, IMU_REG_PWR_MGMT_1, 0x00);
        delay(30);

        if (mpu.begin(mpuDetectedAddress, &Wire)) {
            mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
            mpu.setGyroRange(MPU6050_RANGE_500_DEG);
            mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
            imuDriverMode = IMU_ADAFRUIT_MPU6050;
            imuChipName = "MPU6050 (0x68)";
        } else {
            mpuOnline = false;
            imuDriverMode = IMU_NONE;
            imuChipName = "INIT_FAILED";
            return false;
        }
    } else if (mpuWhoAmI == 0x70 || mpuWhoAmI == 0x71 || mpuWhoAmI == 0x73) {
        if (!initCompatImu6500(mpuDetectedAddress)) {
            mpuOnline = false;
            imuDriverMode = IMU_NONE;
            imuChipName = "INIT_FAILED";
            return false;
        }
        imuDriverMode = IMU_COMPAT_MPU6500;
        imuChipName = (mpuWhoAmI == 0x70) ? "MPU6500 (0x70)" :
                      (mpuWhoAmI == 0x71) ? "MPU9250 (0x71)" : "MPU9255 (0x73)";
    } else {
        mpuOnline = false;
        imuDriverMode = IMU_NONE;
        imuChipName = "UNKNOWN_ID";
        return false;
    }

    float testAx, testAy, testAz, testGx, testGy, testGz, testTemp;
    if (readImuSample(testAx, testAy, testAz, testGx, testGy, testGz, testTemp)) {
        accelX = testAx; accelY = testAy; accelZ = testAz;
        gyroX = testGx; gyroY = testGy; gyroZ = testGz;
        mpuTemperature = testTemp;
        accelMagnitude = sqrt(accelX * accelX + accelY * accelY + accelZ * accelZ);
        gyroMagnitude = sqrt(gyroX * gyroX + gyroY * gyroY + gyroZ * gyroZ);
        mpuOnline = true;
        mpuReadFailStreak = 0;
        Serial.print(F("[IMU] ONLINE: "));
        Serial.println(imuChipName);
        return true;
    }

    mpuOnline = false;
    imuDriverMode = IMU_NONE;
    return false;
}

bool readImuSample(float &ax, float &ay, float &az, float &gx, float &gy, float &gz, float &tempC) {
    if (imuDriverMode == IMU_ADAFRUIT_MPU6050) {
        Wire.beginTransmission(mpuDetectedAddress);
        if (Wire.endTransmission() != 0) {
            return false;
        }
        sensors_event_t a, g, temp;
        mpu.getEvent(&a, &g, &temp);
        if (!isfinite(a.acceleration.x) || !isfinite(g.gyro.x) || !isfinite(temp.temperature)) {
            return false;
        }
        ax = a.acceleration.x;
        ay = a.acceleration.y;
        az = a.acceleration.z;
        gx = g.gyro.x;
        gy = g.gyro.y;
        gz = g.gyro.z;
        tempC = temp.temperature;
        return true;
    }

    if (imuDriverMode == IMU_COMPAT_MPU6500) {
        uint8_t buf[14];
        if (!i2cReadBytes(mpuDetectedAddress, IMU_REG_ACCEL_XOUT_H, 14, buf)) {
            return false;
        }

        bool allZero = true;
        bool allFF = true;
        for (uint8_t i = 0; i < 14; i++) {
            if (buf[i] != 0x00) allZero = false;
            if (buf[i] != 0xFF) allFF = false;
        }
        if (allZero || allFF) {
            return false;
        }

        int16_t rawAx = (int16_t)((buf[0] << 8) | buf[1]);
        int16_t rawAy = (int16_t)((buf[2] << 8) | buf[3]);
        int16_t rawAz = (int16_t)((buf[4] << 8) | buf[5]);
        int16_t rawT  = (int16_t)((buf[6] << 8) | buf[7]);
        int16_t rawGx = (int16_t)((buf[8] << 8) | buf[9]);
        int16_t rawGy = (int16_t)((buf[10] << 8) | buf[11]);
        int16_t rawGz = (int16_t)((buf[12] << 8) | buf[13]);

        const float ACCEL_LSB_8G = 4096.0f;
        const float GRAVITY_MS2  = 9.80665f;
        const float GYRO_LSB_500 = 65.5f;
        const float DEG_TO_RAD_F = 0.01745329252f;

        ax = ((float)rawAx / ACCEL_LSB_8G) * GRAVITY_MS2;
        ay = ((float)rawAy / ACCEL_LSB_8G) * GRAVITY_MS2;
        az = ((float)rawAz / ACCEL_LSB_8G) * GRAVITY_MS2;

        gx = ((float)rawGx / GYRO_LSB_500) * DEG_TO_RAD_F;
        gy = ((float)rawGy / GYRO_LSB_500) * DEG_TO_RAD_F;
        gz = ((float)rawGz / GYRO_LSB_500) * DEG_TO_RAD_F;

        tempC = ((float)rawT / 333.87f) + 21.0f;
        return true;
    }

    return false;
}

// =====================================================================================
// 11. IMU MOVEMENT & PROTOTYPE FALL DETECTION
// =====================================================================================
void updateMPUMovement() {
    if (!mpuOnline) {
        accelX = 0.0f; accelY = 0.0f; accelZ = 0.0f;
        gyroX = 0.0f; gyroY = 0.0f; gyroZ = 0.0f;
        accelMagnitude = 0.0f;
        gyroMagnitude = 0.0f;
        mpuTemperature = 0.0f;
        return;
    }

    float ax, ay, az, gx, gy, gz, tempC;
    if (!readImuSample(ax, ay, az, gx, gy, gz, tempC)) {
        mpuReadFailStreak++;
        if (mpuReadFailStreak >= 5) {
            mpuOnline = false;
            imuDriverMode = IMU_NONE;
            imuChipName = "DISCONNECTED";
            accelX = 0.0f; accelY = 0.0f; accelZ = 0.0f;
            gyroX = 0.0f; gyroY = 0.0f; gyroZ = 0.0f;
            accelMagnitude = 0.0f;
            gyroMagnitude = 0.0f;
            mpuTemperature = 0.0f;
            Serial.println(F("[IMU] Lost I2C communication -> OFFLINE"));
        }
        return;
    }

    mpuReadFailStreak = 0;
    accelX = ax; accelY = ay; accelZ = az;
    gyroX = gx; gyroY = gy; gyroZ = gz;
    mpuTemperature = tempC;

    accelMagnitude = sqrt(accelX * accelX + accelY * accelY + accelZ * accelZ);
    gyroMagnitude  = sqrt(gyroX * gyroX + gyroY * gyroY + gyroZ * gyroZ);

    unsigned long now = millis();

    switch (currentFallState) {
        case FALL_IDLE:
            if (accelMagnitude > FALL_IMPACT_THRESHOLD && gyroMagnitude > FALL_GYRO_THRESHOLD) {
                currentFallState = FALL_IMPACT_TRIGGERED;
                impactTimestamp = now;
                Serial.println(F("[FALL MONITOR] Impact event detected! Monitoring stability..."));
            }
            break;

        case FALL_IMPACT_TRIGGERED:
            if (now - impactTimestamp >= REST_SETTLE_MS) {
                currentFallState = FALL_VERIFYING_REST;
                impactTimestamp = now;
            }
            break;

        case FALL_VERIFYING_REST:
            if (gyroMagnitude > 2.0f || accelMagnitude > 16.0f) {
                currentFallState = FALL_IDLE;
                Serial.println(F("[FALL MONITOR] Worker active after impact. Dismissed."));
            } else if (accelMagnitude >= REST_ACCEL_MIN && accelMagnitude <= REST_ACCEL_MAX && gyroMagnitude <= REST_GYRO_MAX) {
                if (now - impactTimestamp >= REST_CONFIRM_WINDOW_MS) {
                    currentFallState = FALL_CONFIRMED;
                    fallDetected = true;
                    Serial.println(F("[EMERGENCY] FALL CONFIRMED! Send 'r' or scan authorized RFID to reset."));
                }
            }
            break;

        case FALL_CONFIRMED:
            fallDetected = true;
            break;
    }
}

void resetAllAlarms() {
    fallDetected = false;
    manualEmergencyActive = false;
    currentFallState = FALL_IDLE;
    lastDangerTriggerMs = 0;
    manualFanTest = false;
    manualBuzzerTest = BUZ_AUTO;
    Serial.println(F("[SYSTEM] Fall, SOS, and manual test overrides reset -> AUTOMATIC MODE."));
    evaluateSystemStatus();
    controlOutputs();
    enqueueTelemetry();
}

// =====================================================================================
// 12. JSN-SR04T ULTRASONIC SENSOR DRIVER (Median Filter + Water-Level Percentage)
// =====================================================================================
const char* getUltrasonicDiagText(UltrasonicDiagStatus diag) {
    switch (diag) {
        case US_OK:                  return "OK";
        case US_ERR_ECHO_STUCK_HIGH: return "ECHO STUCK HIGH (Check divider/short)";
        case US_ERR_TIMEOUT:         return "TIMEOUT 0us (Check 5V VCC, TRIG/ECHO)";
        case US_ERR_BLIND_ZONE:      return "BLIND ZONE (<20cm)";
        case US_ERR_OUT_OF_RANGE:    return "OUT OF RANGE (>450cm)";
        case US_DISABLED:            return "DISABLED";
        default:                     return "UNKNOWN";
    }
}

float computeWaterLevelPct(float distanceCm) {
    if (distanceCm < 0.0f || WATER_TANK_DEPTH_CM <= 0.0f) {
        return -1.0f;
    }
    // Water level percentage = ((Empty reference distance - Current distance) / Tank depth) * 100
    float pct = ((WATER_EMPTY_DISTANCE_CM - distanceCm) / WATER_TANK_DEPTH_CM) * 100.0f;
    if (pct < 0.0f) pct = 0.0f;
    if (pct > 100.0f) pct = 100.0f;
    return pct;
}

static float medianOfArray(const float *arr, uint8_t count) {
    float tmp[US_FILTER_WINDOW];
    for (uint8_t i = 0; i < count; i++) tmp[i] = arr[i];
    for (uint8_t i = 1; i < count; i++) {
        float key = tmp[i];
        int j = (int)i - 1;
        while (j >= 0 && tmp[j] > key) {
            tmp[j + 1] = tmp[j];
            j--;
        }
        tmp[j + 1] = key;
    }
    if (count % 2 == 1) {
        return tmp[count / 2];
    }
    return 0.5f * (tmp[count / 2 - 1] + tmp[count / 2]);
}

float readJsnSr04t(uint8_t trigPin, uint8_t echoPin, unsigned long &outDurationUs, UltrasonicDiagStatus &outDiag) {
    outDurationUs = 0;

    if (digitalRead(echoPin) == HIGH) {
        outDiag = US_ERR_ECHO_STUCK_HIGH;
        return -1.0f;
    }

    digitalWrite(trigPin, LOW);
    delayMicroseconds(5);

    // 30 us trigger pulse (JSN-SR04T reliably triggers at >= 20 us)
    digitalWrite(trigPin, HIGH);
    delayMicroseconds(30);
    digitalWrite(trigPin, LOW);

    // 30 ms timeout covers up to ~514 cm (> 450 cm JSN_MAX_DISTANCE_CM) without stalling loop
    outDurationUs = pulseIn(echoPin, HIGH, 30000UL);

    if (outDurationUs == 0) {
        outDiag = US_ERR_TIMEOUT;
        return -1.0f;
    }

    float calculatedCm = (float)outDurationUs * 0.0343f / 2.0f;

    if (calculatedCm < JSN_MIN_BLIND_ZONE_CM) {
        outDiag = US_ERR_BLIND_ZONE;
        return -1.0f;
    }
    if (calculatedCm > JSN_MAX_DISTANCE_CM) {
        outDiag = US_ERR_OUT_OF_RANGE;
        return -1.0f;
    }

    outDiag = US_OK;
    return calculatedCm;
}

void updateUltrasonicSensor(UltrasonicSensor &sensor, uint8_t trigPin, uint8_t echoPin) {
    unsigned long durUs = 0;
    UltrasonicDiagStatus diag = US_ERR_TIMEOUT;
    float reading = readJsnSr04t(trigPin, echoPin, durUs, diag);

    sensor.lastPulseUs = durUs;
    sensor.lastDiag = diag;

    if (reading > 0.0f) {
        sensor.samples[sensor.sampleIdx] = reading;
        sensor.sampleIdx = (sensor.sampleIdx + 1) % US_FILTER_WINDOW;
        if (sensor.sampleCount < US_FILTER_WINDOW) {
            sensor.sampleCount++;
        }

        float filteredCm = medianOfArray(sensor.samples, sensor.sampleCount);
        sensor.distanceCm = filteredCm;
        sensor.waterLevelPct = computeWaterLevelPct(filteredCm);
        sensor.failStreak = 0;
        sensor.validStreak++;
        if (sensor.validStreak >= 1) {
            sensor.isOnline = true;
        }
    } else {
        sensor.validStreak = 0;
        sensor.failStreak++;
        if (sensor.failStreak >= 3) {
            sensor.isOnline = false;
            sensor.distanceCm = -1.0f;
            sensor.waterLevelPct = -1.0f;
            sensor.sampleCount = 0;
            sensor.sampleIdx = 0;
        }
    }
}

// =====================================================================================
// 13. ANALOG GAS SENSOR DRIVER (Trimmed-Mean + EMA Filter + Calibrated mV)
// =====================================================================================
void readGasChannel(uint8_t pin, GasChannelFilter &filter, int &outRaw, int &outMv, int &outSensorMv, uint8_t samples) {
    const uint8_t maxSamples = 16;
    uint8_t n = (samples < 4) ? 4 : (samples > maxSamples ? maxSamples : samples);
    int rawBuf[maxSamples];
    int mvBuf[maxSamples];

    for (uint8_t i = 0; i < n; i++) {
        rawBuf[i] = analogRead(pin);
        mvBuf[i] = analogReadMilliVolts(pin);
        delayMicroseconds(150);
    }

    // Insertion sort to discard top/bottom outliers (trimmed mean)
    for (uint8_t i = 1; i < n; i++) {
        int keyR = rawBuf[i];
        int keyM = mvBuf[i];
        int j = (int)i - 1;
        while (j >= 0 && rawBuf[j] > keyR) {
            rawBuf[j + 1] = rawBuf[j];
            mvBuf[j + 1] = mvBuf[j];
            j--;
        }
        rawBuf[j + 1] = keyR;
        mvBuf[j + 1] = keyM;
    }

    uint8_t trim = (n >= 8) ? 2 : 1;
    long rawSum = 0;
    long mvSum = 0;
    uint8_t kept = 0;
    for (uint8_t i = trim; i < (uint8_t)(n - trim); i++) {
        rawSum += rawBuf[i];
        mvSum += mvBuf[i];
        kept++;
    }

    float avgRaw = (kept > 0) ? ((float)rawSum / (float)kept) : (float)rawBuf[0];
    float avgMv  = (kept > 0) ? ((float)mvSum / (float)kept) : (float)mvBuf[0];

    // If reading dropped to disconnected rail (<= MQ_MIN_VALID_RAW), respond immediately
    if (avgRaw <= (float)MQ_MIN_VALID_RAW) {
        filter.initialized = false;
        outRaw = (int)roundf(avgRaw);
        outMv = (int)roundf(avgMv);
    } else {
        if (!filter.initialized) {
            filter.emaRaw = avgRaw;
            filter.emaMv = avgMv;
            filter.initialized = true;
        } else {
            const float alpha = 0.35f;
            filter.emaRaw = alpha * avgRaw + (1.0f - alpha) * filter.emaRaw;
            filter.emaMv  = alpha * avgMv  + (1.0f - alpha) * filter.emaMv;
        }
        outRaw = (int)roundf(filter.emaRaw);
        outMv  = (int)roundf(filter.emaMv);
    }
    outSensorMv = (int)roundf((float)outMv * MQ_VDIV_SCALE);
}

// =====================================================================================
// 14. MFRC522 RFID WORKER IDENTIFICATION
// =====================================================================================
void initializeRFID() {
    SPI.begin(RFID_SCK, RFID_MISO, RFID_MOSI, RFID_SS);

    pinMode(RFID_SS, OUTPUT);
    digitalWrite(RFID_SS, HIGH);
    pinMode(RFID_RST, OUTPUT);
    digitalWrite(RFID_RST, LOW);
    delay(10);
    digitalWrite(RFID_RST, HIGH);
    delay(50);

    rfid.PCD_Init(RFID_SS, RFID_RST);
    delay(50);

    rfidVersion = rfid.PCD_ReadRegister(MFRC522::VersionReg);
    byte txControl = rfid.PCD_ReadRegister(MFRC522::TxControlReg);

    if (rfidVersion == 0x00 || rfidVersion == 0xFF || ((txControl & 0x03) != 0x03)) {
        rfidOnline = false;
        Serial.print(F("[RFID] MFRC522 OFFLINE (VersionReg=0x"));
        if (rfidVersion < 0x10) Serial.print("0");
        Serial.print(rfidVersion, HEX);
        Serial.print(F(", TxControl=0x"));
        if (txControl < 0x10) Serial.print("0");
        Serial.print(txControl, HEX);
        Serial.println(F(")"));
    } else {
        rfidOnline = true;
        Serial.print(F("[RFID] MFRC522 ONLINE (VersionReg=0x"));
        Serial.print(rfidVersion, HEX);
        Serial.println(F(")"));
    }
}

void processPendingRfidResult() {
    if (!pendingRfidResultReady || !netMutex) return;

    bool hasRes = false;
    bool isAuth = false;
    char uidLocal[32] = "";
    char nameLocal[64] = "";
    char stateLocal[32] = "";

    if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(15)) == pdTRUE) {
        if (pendingRfidResultReady) {
            hasRes = true;
            isAuth = pendingRfidAuthorized;
            strncpy(uidLocal, pendingRfidUid, sizeof(uidLocal) - 1);
            strncpy(nameLocal, pendingRfidName, sizeof(nameLocal) - 1);
            strncpy(stateLocal, pendingRfidStatusText, sizeof(stateLocal) - 1);
            pendingRfidResultReady = false;
        }
        xSemaphoreGive(netMutex);
    }

    if (!hasRes) return;

    if (isAuth) {
        workerUID = String(uidLocal);
        workerPresent = true;
        rfidAuthState = "APPROVED";
        rfidWorkerName = String(nameLocal);
        Serial.print(F("[RFID] ENTRY APPROVED -> Worker: "));
        Serial.print(rfidWorkerName.length() > 0 ? rfidWorkerName : workerUID);
        Serial.print(F(" (UID: "));
        Serial.print(workerUID);
        Serial.println(F(")"));

        if (fallDetected || manualEmergencyActive) {
            resetAllAlarms();
        } else {
            evaluateSystemStatus();
            controlOutputs();
            enqueueTelemetry();
        }
    } else {
        workerUID = "NONE";
        workerPresent = false;
        rfidAuthState = "DENIED";
        rfidWorkerName = "";
        Serial.print(F("[RFID] ENTRY DENIED -> Unknown/Unauthorized Card UID: "));
        Serial.println(uidLocal);
        evaluateSystemStatus();
        controlOutputs();
        enqueueTelemetry();
    }
}

void checkRFID() {
    if (!rfidOnline) {
        return;
    }

    if (!rfid.PICC_IsNewCardPresent()) {
        return;
    }

    if (!rfid.PICC_ReadCardSerial()) {
        return;
    }

    String newUID = "";
    for (byte i = 0; i < rfid.uid.size; i++) {
        if (rfid.uid.uidByte[i] < 0x10) {
            newUID += "0";
        }
        newUID += String(rfid.uid.uidByte[i], HEX);
    }
    newUID.toUpperCase();

    unsigned long now = millis();
    bool isDuplicateBounce = (newUID == lastScannedUid) && (now - lastRfidScanMs < RFID_DEBOUNCE_MS);
    lastRfidScanMs = now;
    lastScannedUid = newUID;

    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();

    if (isDuplicateBounce) {
        return;
    }

    Serial.print(F("[RFID] Card detected (UID: "));
    Serial.print(newUID);
    Serial.println(F(") -> Verifying against backend worker registry..."));

    if (netWifiConnected) {
        rfidAuthState = "CHECKING";
    } else {
        // Offline: queue scan for cloud verification; do not grant unverified entry
        workerPresent = false;
        workerUID = "NONE";
        rfidAuthState = "OFFLINE_PENDING";
        Serial.println(F("[RFID] Offline: Scan queued for backend verification. Entry NOT auto-approved."));
    }

    enqueueRfidScan(newUID);
}

// =====================================================================================
// 15. SAFETY HYSTERESIS, VALIDATION & CENTRALIZED STATUS EVALUATION
// =====================================================================================
static void updateAdcLatch(
    int value,
    bool sensorInvalid,
    int enterThresh,
    int exitThresh,
    unsigned long now,
    bool &latched,
    unsigned long &clearSinceMs
) {
    if (sensorInvalid) {
        latched = false;
        clearSinceMs = 0;
        return;
    }
    if (!latched) {
        if (value >= enterThresh) {
            latched = true;
            clearSinceMs = 0;
        }
    } else {
        if (value < exitThresh) {
            if (clearSinceMs == 0) {
                clearSinceMs = now;
            } else if (now - clearSinceMs >= RECOVERY_STABLE_MS) {
                latched = false;
                clearSinceMs = 0;
            }
        } else {
            clearSinceMs = 0;
        }
    }
}

static void updateWaterLatch(
    const UltrasonicSensor &sensor,
    float enterBelowCm,
    float exitAtOrAboveCm,
    float enterAbovePct,
    float exitBelowOrEqPct,
    unsigned long now,
    bool &latched,
    unsigned long &clearSinceMs
) {
    if (!sensor.isOnline || sensor.distanceCm <= 0.0f) {
        latched = false;
        clearSinceMs = 0;
        return;
    }
    bool triggerNow = (sensor.distanceCm < enterBelowCm) || (sensor.waterLevelPct >= enterAbovePct);
    bool clearNow   = (sensor.distanceCm >= exitAtOrAboveCm) && (sensor.waterLevelPct <= exitBelowOrEqPct);

    if (!latched) {
        if (triggerNow) {
            latched = true;
            clearSinceMs = 0;
        }
    } else {
        if (clearNow) {
            if (clearSinceMs == 0) {
                clearSinceMs = now;
            } else if (now - clearSinceMs >= RECOVERY_STABLE_MS) {
                latched = false;
                clearSinceMs = 0;
            }
        } else {
            clearSinceMs = 0;
        }
    }
}

void updateHysteresisLatches(unsigned long now) {
    updateAdcLatch(coRaw, coFault, CO_WARNING_RAW, CO_WARNING_RAW - GAS_WARN_HYST_RAW, now, coWarnLatched, coWarnClearSinceMs);
    updateAdcLatch(coRaw, coFault, CO_DANGER_RAW, CO_DANGER_RAW - GAS_DANGER_HYST_RAW, now, coDangerLatched, coDangerClearSinceMs);
    updateAdcLatch(coRaw, coFault, CO_CRITICAL_RAW, CO_CRITICAL_RAW - GAS_DANGER_HYST_RAW, now, coCritLatched, coCritClearSinceMs);

    updateAdcLatch(methaneRaw, methaneFault, METHANE_WARNING_RAW, METHANE_WARNING_RAW - GAS_WARN_HYST_RAW, now, ch4WarnLatched, ch4WarnClearSinceMs);
    updateAdcLatch(methaneRaw, methaneFault, METHANE_DANGER_RAW, METHANE_DANGER_RAW - GAS_DANGER_HYST_RAW, now, ch4DangerLatched, ch4DangerClearSinceMs);
    updateAdcLatch(methaneRaw, methaneFault, METHANE_CRITICAL_RAW, METHANE_CRITICAL_RAW - GAS_DANGER_HYST_RAW, now, ch4CritLatched, ch4CritClearSinceMs);

    updateWaterLatch(
        water1State,
        WATER_WARNING_CM, WATER_WARNING_CM + WATER_HYST_CM,
        WATER_CAUTION_PCT, WATER_CAUTION_PCT - WATER_HYST_PCT,
        now, w1WarnLatched, w1WarnClearSinceMs
    );
    updateWaterLatch(
        water1State,
        WATER_DANGER_CM, WATER_DANGER_CM + WATER_HYST_CM,
        WATER_DANGER_PCT, WATER_DANGER_PCT - WATER_HYST_PCT,
        now, w1DangerLatched, w1DangerClearSinceMs
    );
    updateWaterLatch(
        water1State,
        WATER_DANGER_CM, WATER_DANGER_CM + WATER_HYST_CM,
        WATER_CRITICAL_PCT, WATER_CRITICAL_PCT - WATER_HYST_PCT,
        now, w1CritLatched, w1CritClearSinceMs
    );

    #if ENABLE_WATER2_SENSOR
    updateWaterLatch(
        water2State,
        WATER_WARNING_CM, WATER_WARNING_CM + WATER_HYST_CM,
        WATER_CAUTION_PCT, WATER_CAUTION_PCT - WATER_HYST_PCT,
        now, w2WarnLatched, w2WarnClearSinceMs
    );
    updateWaterLatch(
        water2State,
        WATER_DANGER_CM, WATER_DANGER_CM + WATER_HYST_CM,
        WATER_DANGER_PCT, WATER_DANGER_PCT - WATER_HYST_PCT,
        now, w2DangerLatched, w2DangerClearSinceMs
    );
    updateWaterLatch(
        water2State,
        WATER_DANGER_CM, WATER_DANGER_CM + WATER_HYST_CM,
        WATER_CRITICAL_PCT, WATER_CRITICAL_PCT - WATER_HYST_PCT,
        now, w2CritLatched, w2CritClearSinceMs
    );
    #else
    w2WarnLatched = false;
    w2DangerLatched = false;
    w2CritLatched = false;
    #endif
}

void evaluateSystemStatus() {
    unsigned long now = millis();
    mqPreheatComplete = (now >= MQ_PREHEAT_WARMUP_MS);

    coFault = (coRaw <= MQ_MIN_VALID_RAW);
    methaneFault = (methaneRaw <= MQ_MIN_VALID_RAW);
    gasSensorsValid = (!coFault) && (!methaneFault);

    waterSensorsValid = water1State.isOnline && (!ENABLE_WATER2_SENSOR || water2State.isOnline);

    updateHysteresisLatches(now);

    gasCritical = coCritLatched || ch4CritLatched;
    gasDanger = gasCritical || coDangerLatched || ch4DangerLatched;
    gasWarning = gasDanger || coWarnLatched || ch4WarnLatched;

    waterCritical = w1CritLatched || w2CritLatched;
    waterDanger = waterCritical || w1DangerLatched || w2DangerLatched;
    waterWarning = waterDanger || w1WarnLatched || w2WarnLatched;

    bool imuFault = ENABLE_MPU6050_SENSOR && (!mpuOnline);
    bool water1Fault = !water1State.isOnline;
    bool water2Fault = ENABLE_WATER2_SENSOR && (!water2State.isOnline);

    // Invalid/offline sensors must NEVER be treated as SAFE
    sensorFault = coFault || methaneFault || water1Fault || water2Fault || imuFault;

    bool rawCriticalNow = manualEmergencyActive || fallDetected || gasCritical || waterCritical;
    bool rawDangerNow = rawCriticalNow || gasDanger || waterDanger;
    if (rawDangerNow) {
        lastDangerTriggerMs = now;
    }
    bool dangerHoldActive = (lastDangerTriggerMs != 0) && ((now - lastDangerTriggerMs) < DANGER_MIN_HOLD_MS);

    String reason = "";
    auto appendReason = [&](const String &part) {
        if (reason.length() > 0) reason += "; ";
        reason += part;
    };

    if (manualEmergencyActive) appendReason("Manual SOS activated");
    if (fallDetected) appendReason("IMU fall / immobility detected");
    if (coCritLatched) appendReason("MQ-7 CO CRITICAL ADC (" + String(coRaw) + ")");
    else if (coDangerLatched) appendReason("MQ-7 CO DANGER ADC (" + String(coRaw) + ")");
    else if (coWarnLatched) appendReason("MQ-7 CO CAUTION ADC (" + String(coRaw) + ")");

    if (ch4CritLatched) appendReason("MQ-4 Methane CRITICAL ADC (" + String(methaneRaw) + ")");
    else if (ch4DangerLatched) appendReason("MQ-4 Methane DANGER ADC (" + String(methaneRaw) + ")");
    else if (ch4WarnLatched) appendReason("MQ-4 Methane CAUTION ADC (" + String(methaneRaw) + ")");

    if (waterDanger) {
        String w1Str = water1State.isOnline ? (String(water1State.distanceCm, 1) + "cm/" + String(water1State.waterLevelPct, 0) + "%") : "OFFLINE";
        String w2Str = water2State.isOnline ? (String(water2State.distanceCm, 1) + "cm/" + String(water2State.waterLevelPct, 0) + "%") : "OFFLINE";
        appendReason(String(waterCritical ? "CRITICAL water level (" : "High water DANGER (") + "W1=" + w1Str + ", W2=" + w2Str + ")");
    } else if (waterWarning) {
        String w1Str = water1State.isOnline ? (String(water1State.distanceCm, 1) + "cm/" + String(water1State.waterLevelPct, 0) + "%") : "OFFLINE";
        String w2Str = water2State.isOnline ? (String(water2State.distanceCm, 1) + "cm/" + String(water2State.waterLevelPct, 0) + "%") : "OFFLINE";
        appendReason("Water rising CAUTION (W1=" + w1Str + ", W2=" + w2Str + ")");
    }

    if (sensorFault) {
        String faults = "SENSOR ERROR:";
        if (coFault) faults += " MQ-7 offline";
        if (methaneFault) faults += " MQ-4 offline";
        if (water1Fault) faults += " Water1 offline";
        if (water2Fault) faults += " Water2 offline";
        if (imuFault) faults += " MPU6050 offline";
        appendReason(faults);
    }

    if (!mqPreheatComplete) {
        unsigned long remSec = (MQ_PREHEAT_WARMUP_MS - now + 999UL) / 1000UL;
        appendReason("MQ preheating (" + String(remSec) + "s left, uncalibrated)");
    } else if (!MQ_CALIBRATED) {
        appendReason("MQ uncalibrated raw ADC");
    }

    // Priority: 1. CRITICAL / EMERGENCY -> 2. DANGER -> 3. CAUTION -> 4. SAFE
    if (rawCriticalNow) {
        currentSafetyTier = TIER_CRITICAL;
        criticalEmergency = true;
        systemStatus = "DANGER"; // Backend-compatible schema value; reason carries [CRITICAL]
        reason = "[CRITICAL EMERGENCY] " + reason;
    } else if (rawDangerNow || dangerHoldActive) {
        currentSafetyTier = TIER_DANGER;
        criticalEmergency = false;
        systemStatus = "DANGER";
        if (reason.length() == 0) {
            reason = "Danger recovery hold window active";
        }
    } else if (gasWarning || waterWarning || sensorFault) {
        currentSafetyTier = TIER_CAUTION;
        criticalEmergency = false;
        systemStatus = "CAUTION";
    } else {
        currentSafetyTier = TIER_SAFE;
        criticalEmergency = false;
        systemStatus = "SAFE";
        if (reason.length() == 0) {
            reason = "All connected hardware sensors valid and within configured thresholds";
        }
    }

    statusReason = reason;
}

// =====================================================================================
// 16. AUTOMATIC HARDWARE OUTPUT CONTROL (3-Colour LED, Buzzer, 12V Fan Relay)
// =====================================================================================
void controlOutputs() {
    String prevLed = ledState;

    // Strictly one status LED color active at a time
    setSafetyLedOutput(currentSafetyTier);

    if (currentSafetyTier == TIER_CRITICAL) {
        setBuzzerOutput(true);
        bool autoFanCrit = FAN_ON_CRITICAL || gasDanger || gasWarning || (FAN_ON_ALL_DANGER != 0);
        setFanOutput(autoFanCrit || manualFanTest, true);
    } else if (currentSafetyTier == TIER_DANGER) {
        setBuzzerOutput(BUZZER_ON_DANGER || (manualBuzzerTest == BUZ_TEST_ON));
        bool autoFanDanger = (gasDanger && FAN_ON_DANGER) || gasWarning || (FAN_ON_ALL_DANGER != 0);
        setFanOutput(autoFanDanger || manualFanTest, true);
    } else if (currentSafetyTier == TIER_CAUTION) {
        // Buzzer OFF during CAUTION unless manual buzzer test 'b' is active
        setBuzzerOutput(manualBuzzerTest == BUZ_TEST_ON);
        bool autoFanCaution = (gasWarning && FAN_ON_GAS_WARNING);
        setFanOutput(autoFanCaution || manualFanTest, false);
    } else {
        setBuzzerOutput(manualBuzzerTest == BUZ_TEST_ON);
        setFanOutput(manualFanTest, false);
    }

    if (ledState != prevLed) {
        Serial.print(F("[STATUS LED] -> "));
        Serial.println(ledState);
    }
}

// =====================================================================================
// 17. TELEMETRY & SINGLE-LINE JSON SERIAL OUTPUT
// =====================================================================================
void printTelemetryAndJson() {
    int pendingQ = 0;
    if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
        pendingQ = tqCount;
        xSemaphoreGive(netMutex);
    }

    const char *tierText = (currentSafetyTier == TIER_CRITICAL) ? "CRITICAL" :
                           (currentSafetyTier == TIER_DANGER)   ? "DANGER" :
                           (currentSafetyTier == TIER_CAUTION)  ? "CAUTION" : "SAFE";

    Serial.println();
    Serial.println(F("----------------------------------------------------"));
    Serial.print(F("STATUS: ")); Serial.print(tierText);
    Serial.print(F(" | LED=")); Serial.print(ledState);
    Serial.print(F(" | FAN=")); Serial.print(fanOn ? F("ON") : F("OFF"));
    Serial.print(F(" | BUZZER=")); Serial.println(buzzerOn ? F("ON") : F("OFF"));
    Serial.print(F("REASON: ")); Serial.println(statusReason);

    Serial.print(F("GAS   : CO_RAW=")); Serial.print(coRaw);
    Serial.print(F(" (")); Serial.print(coMv); Serial.print(F("mV) | CH4_RAW="));
    Serial.print(methaneRaw); Serial.print(F(" (")); Serial.print(methaneMv);
    Serial.print(F("mV) | Valid=")); Serial.print(gasSensorsValid ? F("YES") : F("NO (FAULT)"));
    Serial.print(F(" | Cal=")); Serial.print(MQ_CALIBRATED ? F("YES") : F("UNCALIBRATED"));
    Serial.print(F(" | Preheat=")); Serial.println(mqPreheatComplete ? F("DONE") : F("WARMING"));

    Serial.print(F("WATER : W1="));
    if (water1State.isOnline) {
        Serial.print(water1State.distanceCm, 1); Serial.print(F("cm ("));
        Serial.print(water1State.waterLevelPct, 0); Serial.print(F("%)"));
    } else {
        Serial.print(F("OFFLINE[")); Serial.print(getUltrasonicDiagText(water1State.lastDiag)); Serial.print(F("]"));
    }
    Serial.print(F(" | W2="));
    if (water2State.isOnline) {
        Serial.print(water2State.distanceCm, 1); Serial.print(F("cm ("));
        Serial.print(water2State.waterLevelPct, 0); Serial.print(F("%)"));
    } else {
        Serial.print(F("OFFLINE[")); Serial.print(getUltrasonicDiagText(water2State.lastDiag)); Serial.print(F("]"));
    }
    Serial.print(F(" | Valid=")); Serial.println(waterSensorsValid ? F("YES") : F("NO"));

    Serial.print(F("IMU   : ")); Serial.print(mpuOnline ? imuChipName : String(ENABLE_MPU6050_SENSOR ? "OFFLINE" : "DISABLED"));
    if (mpuOnline) {
        Serial.print(F(" | |a|=")); Serial.print(safeFloat(accelMagnitude, 0.0f), 2);
        Serial.print(F(" m/s^2 | Fall=")); Serial.println(fallDetected ? F("YES") : F("NO"));
    } else {
        Serial.println(F(" | SENSOR OFFLINE (No motion data)"));
    }

    Serial.print(F("RFID  : ")); Serial.print(rfidOnline ? F("ONLINE") : F("OFFLINE"));
    Serial.print(F(" | Auth=")); Serial.print(rfidAuthState);
    Serial.print(F(" | UID=")); Serial.print(workerUID);
    Serial.print(F(" | Present=")); Serial.println(workerPresent ? F("YES") : F("NO"));

    Serial.print(F("CLOUD : WiFi=")); Serial.print(netWifiConnected ? F("ONLINE") : F("OFFLINE"));
    if (netWifiConnected) {
        Serial.print(F(" (")); Serial.print(netWifiRssi); Serial.print(F("dBm)"));
    }
    Serial.print(F(" | HTTP=")); Serial.print(netLastHttpCode);
    Serial.print(F(" | Queue=")); Serial.print(pendingQ);
    Serial.print(F(" | Sent=")); Serial.println(netTotalUploaded);

    // Single-line JSON telemetry summary
    Serial.print(F("{\"device_id\":\"")); Serial.print(F(DEVICE_ID));
    Serial.print(F("\",\"co_raw\":")); Serial.print(coRaw);
    Serial.print(F(",\"methane_raw\":")); Serial.print(methaneRaw);
    Serial.print(F(",\"water1_cm\":"));
    Serial.print(water1State.isOnline ? String(water1State.distanceCm, 1) : String("-1.0"));
    Serial.print(F(",\"water1_pct\":"));
    Serial.print(water1State.isOnline ? String(water1State.waterLevelPct, 1) : String("-1.0"));
    Serial.print(F(",\"water2_cm\":"));
    Serial.print(water2State.isOnline ? String(water2State.distanceCm, 1) : String("-1.0"));
    Serial.print(F(",\"water2_pct\":"));
    Serial.print(water2State.isOnline ? String(water2State.waterLevelPct, 1) : String("-1.0"));
    Serial.print(F(",\"worker_uid\":\"")); Serial.print(workerUID); Serial.print(F("\""));
    Serial.print(F(",\"worker_present\":")); Serial.print(workerPresent ? F("true") : F("false"));
    Serial.print(F(",\"fan_on\":")); Serial.print(fanOn ? F("true") : F("false"));
    Serial.print(F(",\"buzzer_on\":")); Serial.print(buzzerOn ? F("true") : F("false"));
    Serial.print(F(",\"gas_sensors_valid\":")); Serial.print(gasSensorsValid ? F("true") : F("false"));
    Serial.print(F(",\"water_sensors_valid\":")); Serial.print(waterSensorsValid ? F("true") : F("false"));
    Serial.print(F(",\"gas_danger\":")); Serial.print(gasDanger ? F("true") : F("false"));
    Serial.print(F(",\"led_state\":\"")); Serial.print(ledState); Serial.print(F("\""));
    Serial.print(F(",\"wifi_connected\":")); Serial.print(netWifiConnected ? F("true") : F("false"));
    Serial.print(F(",\"status\":\"")); Serial.print(tierText); Serial.println(F("\"}"));
}

// =====================================================================================
// 18. THREAD-SAFE OFFLINE TELEMETRY QUEUE & CORE-0 CLOUD SYNC TASK
// =====================================================================================
void enqueueTelemetry() {
    if (!netMutex) return;

    TelemetryPacket pkt;
    memset(&pkt, 0, sizeof(pkt));
    strncpy(pkt.deviceId, DEVICE_ID, sizeof(pkt.deviceId) - 1);
    strncpy(pkt.workerUid, workerUID.c_str(), sizeof(pkt.workerUid) - 1);
    strncpy(pkt.imuChip, (mpuOnline ? imuChipName.c_str() : (ENABLE_MPU6050_SENSOR ? "OFFLINE" : "DISABLED")), sizeof(pkt.imuChip) - 1);
    strncpy(pkt.safetyStatus, systemStatus.c_str(), sizeof(pkt.safetyStatus) - 1);
    strncpy(pkt.ledState, ledState.c_str(), sizeof(pkt.ledState) - 1);
    strncpy(pkt.statusReason, statusReason.c_str(), sizeof(pkt.statusReason) - 1);

    pkt.coRaw = coRaw;
    pkt.coMv = coMv;
    pkt.methaneRaw = methaneRaw;
    pkt.methaneMv = methaneMv;
    pkt.water1Cm = water1State.isOnline ? safeFloat(water1State.distanceCm, -1.0f) : -1.0f;
    pkt.water2Cm = water2State.isOnline ? safeFloat(water2State.distanceCm, -1.0f) : -1.0f;
    pkt.water1Pct = water1State.isOnline ? safeFloat(water1State.waterLevelPct, -1.0f) : -1.0f;
    pkt.water2Pct = water2State.isOnline ? safeFloat(water2State.waterLevelPct, -1.0f) : -1.0f;
    pkt.water1Online = water1State.isOnline;
    pkt.water2Online = water2State.isOnline;
    pkt.mpuOnline = mpuOnline;
    if (mpuOnline) {
        pkt.accelX = safeFloat(accelX, 0.0f);
        pkt.accelY = safeFloat(accelY, 0.0f);
        pkt.accelZ = safeFloat(accelZ, 0.0f);
        pkt.accelMag = safeFloat(accelMagnitude, 0.0f);
        pkt.gyroX = safeFloat(gyroX, 0.0f);
        pkt.gyroY = safeFloat(gyroY, 0.0f);
        pkt.gyroZ = safeFloat(gyroZ, 0.0f);
        pkt.gyroMag = safeFloat(gyroMagnitude, 0.0f);
        pkt.imuTempC = safeFloat(mpuTemperature, 0.0f);
    } else {
        pkt.accelX = 0.0f;
        pkt.accelY = 0.0f;
        pkt.accelZ = 0.0f;
        pkt.accelMag = 0.0f;
        pkt.gyroX = 0.0f;
        pkt.gyroY = 0.0f;
        pkt.gyroZ = 0.0f;
        pkt.gyroMag = 0.0f;
        pkt.imuTempC = 0.0f;
    }
    pkt.fallDetected = fallDetected;
    pkt.rfidOnline = rfidOnline;
    pkt.workerPresent = workerPresent;
    pkt.gasSensorsValid = gasSensorsValid;
    pkt.waterSensorsValid = waterSensorsValid;
    pkt.gasDanger = gasDanger;
    pkt.gasWarning = gasWarning;
    pkt.waterDanger = waterDanger;
    pkt.waterWarning = waterWarning;
    pkt.workerEmergency = fallDetected || manualEmergencyActive;
    pkt.criticalEmergency = criticalEmergency;
    pkt.sensorFault = sensorFault;
    pkt.buzzerOn = buzzerOn;
    pkt.fanOn = fanOn;
    pkt.mqPreheating = !mqPreheatComplete;
    pkt.mqCalibrated = (MQ_CALIBRATED != 0);
    pkt.uptimeMs = millis();

    if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
        if (tqCount >= OFFLINE_QUEUE_CAPACITY) {
            tqHead = (tqHead + 1) % OFFLINE_QUEUE_CAPACITY;
            tqCount--;
        }
        telemetryQueue[tqTail] = pkt;
        tqTail = (tqTail + 1) % OFFLINE_QUEUE_CAPACITY;
        tqCount++;
        xSemaphoreGive(netMutex);
    }
}

void enqueueRfidScan(const String &uid) {
    if (!netMutex || uid.length() < 2 || uid == "NONE") return;

    RfidScanPacket pkt;
    memset(&pkt, 0, sizeof(pkt));
    strncpy(pkt.uid, uid.c_str(), sizeof(pkt.uid) - 1);

    if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
        if (rqCount >= RFID_QUEUE_CAPACITY) {
            rqHead = (rqHead + 1) % RFID_QUEUE_CAPACITY;
            rqCount--;
        }
        rfidQueue[rqTail] = pkt;
        rqTail = (rqTail + 1) % RFID_QUEUE_CAPACITY;
        rqCount++;
        xSemaphoreGive(netMutex);
    }
}

static void sanitizeJsonText(const char *src, char *dst, size_t dstLen) {
    size_t j = 0;
    for (size_t i = 0; src[i] != '\0' && j + 1 < dstLen; i++) {
        char c = src[i];
        if (c == '"' || c == '\\') {
            dst[j++] = '\'';
        } else if ((unsigned char)c >= 0x20) {
            dst[j++] = c;
        }
    }
    dst[j] = '\0';
}

static const char* authModeName(wifi_auth_mode_t mode) {
    switch (mode) {
        case WIFI_AUTH_OPEN:            return "OPEN";
        case WIFI_AUTH_WEP:             return "WEP";
        case WIFI_AUTH_WPA_PSK:         return "WPA_PSK";
        case WIFI_AUTH_WPA2_PSK:        return "WPA2_PSK";
        case WIFI_AUTH_WPA_WPA2_PSK:    return "WPA_WPA2_PSK";
        case WIFI_AUTH_WPA2_ENTERPRISE: return "WPA2_ENT";
        case WIFI_AUTH_WPA3_PSK:        return "WPA3_PSK";
        case WIFI_AUTH_WPA2_WPA3_PSK:   return "WPA2_WPA3_PSK";
        default:                        return "OTHER";
    }
}

static void onWifiEvent(arduino_event_id_t event, arduino_event_info_t info) {
    if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) {
        uint8_t reason = info.wifi_sta_disconnected.reason;
        lastWifiDiscReason = reason;
        wifiDiscEventPending = true;
    } else if (event == ARDUINO_EVENT_WIFI_STA_GOT_IP) {
        lastWifiDiscReason = 0;
        wifiDiscEventPending = false;
    }
}

static void recordUploadFailure(int code, const char *errMsg) {
    netLastHttpCode = code;
    netLastFailHttpCode = code;
    netLastFailMs = millis();
    netBackendOk = false;
    netTotalFailed = netTotalFailed + 1;
    if (errMsg && errMsg[0] != '\0') {
        sanitizeJsonText(errMsg, netLastUploadError, sizeof(netLastUploadError));
    } else if (code < 0) {
        sanitizeJsonText(HTTPClient::errorToString(code).c_str(), netLastUploadError, sizeof(netLastUploadError));
    } else {
        snprintf(netLastUploadError, sizeof(netLastUploadError), "HTTP %d", code);
    }
}

static void extractJsonStringField(const String &json, const char *key, char *outBuf, size_t outLen) {
    if (!outBuf || outLen == 0) return;
    outBuf[0] = '\0';
    String pattern = String("\"") + key + "\":\"";
    int idx = json.indexOf(pattern);
    if (idx < 0) return;
    int start = idx + pattern.length();
    int end = json.indexOf('"', start);
    if (end < 0) return;
    String val = json.substring(start, end);
    strncpy(outBuf, val.c_str(), outLen - 1);
    outBuf[outLen - 1] = '\0';
}

static int postJsonToBackend(
    const char *url,
    const char *jsonPayload,
    char *errOut = nullptr,
    size_t errOutLen = 0,
    String *respOut = nullptr
) {
    HTTPClient http;
    http.setConnectTimeout(HTTP_TIMEOUT_MS);
    http.setTimeout(HTTP_TIMEOUT_MS);
    http.setReuse(false);
    http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);

    bool isHttps = (strncmp(url, "https://", 8) == 0);
    int httpCode = -1;
    if (errOut && errOutLen > 0) {
        errOut[0] = '\0';
    }
    if (respOut) {
        *respOut = "";
    }

    auto executePost = [&](WiFiClient &client) {
        if (http.begin(client, url)) {
            http.addHeader("Content-Type", "application/json");
            httpCode = http.POST((uint8_t *)jsonPayload, strlen(jsonPayload));
            if (httpCode < 0) {
                String errStr = HTTPClient::errorToString(httpCode);
                Serial.print(F("[HTTP] Transport error: "));
                Serial.println(errStr);
                if (errOut && errOutLen > 0) {
                    snprintf(errOut, errOutLen, "HTTP %d (%s)", httpCode, errStr.c_str());
                }
            } else if (httpCode >= 400) {
                String errBody = http.getString();
                if (httpCode == 422 || httpCode == 400) {
                    Serial.print(F("[HTTP] Validation error: "));
                    Serial.println(errBody);
                }
                if (errOut && errOutLen > 0) {
                    char cleanBody[64];
                    sanitizeJsonText(errBody.c_str(), cleanBody, sizeof(cleanBody));
                    if (cleanBody[0] != '\0') {
                        snprintf(errOut, errOutLen, "HTTP %d: %s", httpCode, cleanBody);
                    } else {
                        snprintf(errOut, errOutLen, "HTTP %d", httpCode);
                    }
                }
            } else if (respOut) {
                *respOut = http.getString();
            }
            http.end();
        } else if (errOut && errOutLen > 0) {
            snprintf(errOut, errOutLen, "HTTP begin failed");
        }
    };

    if (isHttps) {
        WiFiClientSecure secureClient;
        secureClient.setInsecure();
        secureClient.setTimeout((HTTP_TIMEOUT_MS + 999) / 1000);
        executePost(secureClient);
    } else {
        WiFiClient plainClient;
        executePost(plainClient);
    }
    return httpCode;
}

static bool scanForTargetAp(const char *targetSsid, int32_t &outChannel, bool &outWpa3Only) {
    outChannel = 0;
    outWpa3Only = false;
    diagApFound = 0;
    diagTrimFound = 0;
    diagApCh = 0;
    diagApRssi = -999;
    strncpy(diagApAuth, "NONE", sizeof(diagApAuth) - 1);

    int count = WiFi.scanNetworks(false, true);
    diagScanCount = count;
    if (count < 0) {
        Serial.println(F("[WIFI] 2.4GHz scan failed."));
        return false;
    }

    int bestIdx = -1;
    int32_t bestRssi = -999;
    String targetTrim = String(targetSsid);
    targetTrim.trim();
    for (int i = 0; i < count; i++) {
        String s = WiFi.SSID(i);
        String sTrim = s;
        sTrim.trim();
        if (sTrim == targetTrim) {
            diagTrimFound = 1;
        }
        if (s == targetSsid && WiFi.RSSI(i) > bestRssi) {
            bestRssi = WiFi.RSSI(i);
            bestIdx = i;
        }
    }

    if (bestIdx >= 0) {
        wifi_auth_mode_t auth = WiFi.encryptionType(bestIdx);
        outChannel = WiFi.channel(bestIdx);
        outWpa3Only = (auth == WIFI_AUTH_WPA3_PSK);
        diagApFound = 1;
        diagApCh = (int)outChannel;
        diagApRssi = bestRssi;
        strncpy(diagApAuth, authModeName(auth), sizeof(diagApAuth) - 1);
        diagApAuth[sizeof(diagApAuth) - 1] = '\0';
        Serial.print(F("[WIFI] Scan found '"));
        Serial.print(targetSsid);
        Serial.print(F("' | CH=")); Serial.print(outChannel);
        Serial.print(F(" | RSSI=")); Serial.print(bestRssi);
        Serial.print(F("dBm | Auth=")); Serial.println(authModeName(auth));
        if (outWpa3Only) {
            Serial.println(F("[WIFI] WARNING: AP is WPA3-only! Switch Android Hotspot Security to WPA2/WPA3 or WPA2-Personal."));
        }
        WiFi.scanDelete();
        return true;
    }

    Serial.print(F("[WIFI] 2.4GHz scan did NOT see SSID '"));
    Serial.print(targetSsid);
    Serial.print(F("' (visible APs="));
    Serial.print(count);
    Serial.println(F("). Ensure Android Hotspot is ON and AP Band = 2.4 GHz."));
    int shown = min(count, 5);
    for (int i = 0; i < shown; i++) {
        Serial.print(F("       AP: "));
        Serial.print(WiFi.SSID(i));
        Serial.print(F(" (CH=")); Serial.print(WiFi.channel(i));
        Serial.print(F(", RSSI=")); Serial.print(WiFi.RSSI(i));
        Serial.print(F("dBm, ")); Serial.print(authModeName(WiFi.encryptionType(i)));
        Serial.println(F(")"));
    }
    WiFi.scanDelete();
    return false;
}

void networkTask(void *pvParameters) {
    (void)pvParameters;

    // Disable SDK flash persistence & internal auto-reconnect so stale flash
    // credentials or internal ASSOC_LEAVE events cannot mask real error reasons.
    WiFi.persistent(false);
    WiFi.onEvent(onWifiEvent);
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(false);
    WiFi.disconnect(false, true);
    vTaskDelay(pdMS_TO_TICKS(150));

    WiFi.setSleep(false);
    WiFi.setTxPower(WIFI_TX_POWER_LEVEL);
    WiFi.setMinSecurity(WIFI_AUTH_WPA_PSK);
    WiFi.setScanMethod(WIFI_ALL_CHANNEL_SCAN);
    WiFi.setSortMethod(WIFI_CONNECT_AP_BY_SIGNAL);
    WiFi.setHostname(DEVICE_ID);

    unsigned long lastWifiAttempt = 0;
    unsigned long wifiAttemptStartMs = 0;
    bool wifiAttemptActive = false;
    unsigned long wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
    unsigned long lastPlaceholderNotice = 0;
    bool prevWifiConnected = false;
    bool needScanBeforeAttempt = true;
    bool dnsChecked = false;

    static char jsonBuf[1792];
    static TelemetryPacket pkt;
    char cleanReason[192];
    char cleanImuChip[32];
    char cleanUid[32];
    char cleanLastErr[96];
    char errBuf[96];
    char imuFieldsBuf[256];

    for (;;) {
        char ssidLocal[64];
        char passLocal[64];
        bool forceReconn = false;

        if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
            strncpy(ssidLocal, activeWifiSsid, sizeof(ssidLocal));
            strncpy(passLocal, activeWifiPass, sizeof(passLocal));
            forceReconn = wifiForceReconnect;
            wifiForceReconnect = false;
            xSemaphoreGive(netMutex);
        } else {
            vTaskDelay(pdMS_TO_TICKS(200));
            continue;
        }

        if (strlen(ssidLocal) == 0 || strcmp(ssidLocal, "YOUR_WIFI_SSID") == 0) {
            netWifiConnected = false;
            wifiAttemptActive = false;
            unsigned long now = millis();
            if (now - lastPlaceholderNotice >= 30000UL || lastPlaceholderNotice == 0) {
                lastPlaceholderNotice = now;
                Serial.println(F("[WIFI] Not configured yet. Edit firmware/include/wifi_secrets.h OR send: wifi:SSID,PASSWORD"));
            }
            vTaskDelay(pdMS_TO_TICKS(500));
            continue;
        }

        if (forceReconn) {
            WiFi.disconnect(false, false);
            vTaskDelay(pdMS_TO_TICKS(150));
            lastWifiAttempt = 0;
            wifiAttemptActive = false;
            wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
            needScanBeforeAttempt = true;
            lastWifiDiscReason = 0;
            wifiDiscEventPending = false;
        }

        bool hasValidIp = (WiFi.status() == WL_CONNECTED) && (WiFi.localIP() != IPAddress(0, 0, 0, 0));

        if (!hasValidIp) {
            if (prevWifiConnected) {
                prevWifiConnected = false;
                netWifiConnected = false;
                wifiAttemptActive = false;
                dnsChecked = false;
                needScanBeforeAttempt = true;
                Serial.print(F("[WIFI] Connection lost (reason="));
                Serial.print((int)lastWifiDiscReason);
                Serial.print(F(" "));
                Serial.print(WiFi.STA.disconnectReasonName((wifi_err_reason_t)lastWifiDiscReason));
                Serial.println(F("). Local safety continues; queuing readings."));
            }

            unsigned long now = millis();
            if (wifiAttemptActive) {
                if (wifiDiscEventPending) {
                    wifiDiscEventPending = false;
                    uint8_t r = lastWifiDiscReason;
                    Serial.print(F("[WIFI] AP disconnect event: reason="));
                    Serial.print((int)r);
                    Serial.print(F(" ("));
                    Serial.print(WiFi.STA.disconnectReasonName((wifi_err_reason_t)r));
                    Serial.println(F(")"));

                    if (r != WIFI_REASON_ASSOC_LEAVE) {
                        if (r == WIFI_REASON_AUTH_FAIL || r == WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT ||
                            r == WIFI_REASON_HANDSHAKE_TIMEOUT || r == WIFI_REASON_MIC_FAILURE ||
                            r == WIFI_REASON_AUTH_EXPIRE) {
                            Serial.println(F("[WIFI] Hint: Verify password, hotspot WPA2/WPA3 compatibility, and USB power stability."));
                        } else if (r == WIFI_REASON_NO_AP_FOUND ||
                                   r == WIFI_REASON_NO_AP_FOUND_IN_AUTHMODE_THRESHOLD ||
                                   r == WIFI_REASON_NO_AP_FOUND_IN_RSSI_THRESHOLD) {
                            Serial.println(F("[WIFI] Hint: Hotspot not found on 2.4GHz. Verify exact SSID (incl. spaces) & AP Band = 2.4 GHz."));
                        }
                        WiFi.disconnect(false, false);
                        wifiAttemptActive = false;
                        needScanBeforeAttempt = true;
                        lastWifiAttempt = now;
                    }
                } else if (now - wifiAttemptStartMs >= WIFI_CONNECT_TIMEOUT_MS) {
                    wl_status_t st = WiFi.status();
                    Serial.print(F("[WIFI] Connection attempt timed out (status="));
                    Serial.print((int)st);
                    if (lastWifiDiscReason != 0) {
                        Serial.print(F(", reason="));
                        Serial.print((int)lastWifiDiscReason);
                        Serial.print(F(" "));
                        Serial.print(WiFi.STA.disconnectReasonName((wifi_err_reason_t)lastWifiDiscReason));
                    }
                    Serial.println(F("). Resetting STA for retry."));
                    WiFi.disconnect(false, false);
                    wifiAttemptActive = false;
                    needScanBeforeAttempt = true;
                    lastWifiAttempt = now;
                }
            } else if (lastWifiAttempt == 0 || (now - lastWifiAttempt >= wifiBackoffMs)) {
                int32_t apChannel = 0;
                bool wpa3Only = false;
                if (needScanBeforeAttempt) {
                    scanForTargetAp(ssidLocal, apChannel, wpa3Only);
                    needScanBeforeAttempt = false;
                }

                lastWifiAttempt = now;
                wifiAttemptStartMs = now;
                wifiAttemptActive = true;
                wifiDiscEventPending = false;
                lastWifiDiscReason = 0;

                Serial.print(F("[WIFI] Connecting to 2.4GHz SSID: "));
                Serial.println(ssidLocal);
                if (strlen(passLocal) == 0) {
                    WiFi.begin(ssidLocal, nullptr, apChannel);
                } else {
                    WiFi.begin(ssidLocal, passLocal, apChannel);
                }
                wifiBackoffMs = min(wifiBackoffMs * 2UL, WIFI_RECONNECT_MAX_MS);
            }

            vTaskDelay(pdMS_TO_TICKS(350));
            continue;
        }

        if (!prevWifiConnected) {
            prevWifiConnected = true;
            wifiAttemptActive = false;
            wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
            Serial.print(F("[WIFI] Connected! IP="));
            Serial.print(WiFi.localIP());
            Serial.print(F(" | GW="));
            Serial.print(WiFi.gatewayIP());
            Serial.print(F(" | RSSI="));
            Serial.print(WiFi.RSSI());
            Serial.println(F(" dBm"));
        }

        netWifiConnected = true;
        netWifiRssi = WiFi.RSSI();

        if (!dnsChecked) {
            IPAddress backendIp;
            if (WiFi.hostByName("sewerguard-6t1t.onrender.com", backendIp)) {
                Serial.print(F("[CLOUD] DNS resolved sewerguard-6t1t.onrender.com -> "));
                Serial.println(backendIp);
                dnsChecked = true;
                netDnsOk = true;
            } else {
                netDnsOk = false;
                recordUploadFailure(-1, "DNS lookup failed for backend host");
                Serial.println(F("[CLOUD] DNS lookup failed! Ensure mobile data/internet is enabled on hotspot."));
                vTaskDelay(pdMS_TO_TICKS(3000));
                continue;
            }
        }

        // 1. Drain queued RFID scans first & parse authorization result
        bool hasRfid = false;
        RfidScanPacket scanPkt;
        if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
            if (rqCount > 0) {
                scanPkt = rfidQueue[rqHead];
                hasRfid = true;
            }
            xSemaphoreGive(netMutex);
        }

        if (hasRfid) {
            sanitizeJsonText(scanPkt.uid, cleanUid, sizeof(cleanUid));
            snprintf(jsonBuf, sizeof(jsonBuf), "{\"rfid_uid\":\"%s\"}", cleanUid);
            String rfidRespBody;
            int code = postJsonToBackend(BACKEND_BASE_URL RFID_SCAN_ENDPOINT, jsonBuf, errBuf, sizeof(errBuf), &rfidRespBody);
            if ((code >= 200 && code < 300) || code == 400 || code == 422) {
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (rqCount > 0) {
                        rqHead = (rqHead + 1) % RFID_QUEUE_CAPACITY;
                        rqCount--;
                    }
                    if (code >= 200 && code < 300) {
                        char resVal[24] = "";
                        char wName[64] = "";
                        extractJsonStringField(rfidRespBody, "result", resVal, sizeof(resVal));
                        extractJsonStringField(rfidRespBody, "worker_name", wName, sizeof(wName));
                        bool isAuthorized = (strcmp(resVal, "authorized") == 0);
                        pendingRfidAuthorized = isAuthorized;
                        strncpy(pendingRfidUid, cleanUid, sizeof(pendingRfidUid) - 1);
                        pendingRfidUid[sizeof(pendingRfidUid) - 1] = '\0';
                        strncpy(pendingRfidName, wName, sizeof(pendingRfidName) - 1);
                        pendingRfidName[sizeof(pendingRfidName) - 1] = '\0';
                        strncpy(pendingRfidStatusText, isAuthorized ? "APPROVED" : "DENIED", sizeof(pendingRfidStatusText) - 1);
                        pendingRfidResultReady = true;
                    }
                    xSemaphoreGive(netMutex);
                }
                if (code >= 200 && code < 300) {
                    netLastHttpCode = code;
                    Serial.print(F("[CLOUD] RFID scan verified (HTTP "));
                    Serial.print(code);
                    Serial.println(F(")"));
                } else {
                    recordUploadFailure(code, errBuf);
                }
            } else {
                recordUploadFailure(code, errBuf);
                vTaskDelay(pdMS_TO_TICKS(2000));
                continue;
            }
        }

        // 2. Drain queued telemetry packets (up to 3 per pass)
        for (int batch = 0; batch < 3; batch++) {
            bool hasPkt = false;
            int pendingBefore = 0;
            int pendingAfter = 0;

            if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                if (tqCount > 0) {
                    pkt = telemetryQueue[tqHead];
                    pendingBefore = tqCount;
                    hasPkt = true;
                }
                xSemaphoreGive(netMutex);
            }

            if (!hasPkt || WiFi.status() != WL_CONNECTED) {
                break;
            }

            sanitizeJsonText(pkt.statusReason, cleanReason, sizeof(cleanReason));
            sanitizeJsonText(pkt.imuChip, cleanImuChip, sizeof(cleanImuChip));
            sanitizeJsonText(pkt.workerUid, cleanUid, sizeof(cleanUid));
            sanitizeJsonText(netLastUploadError, cleanLastErr, sizeof(cleanLastErr));
            long failAgeSec = (netLastFailMs > 0) ? (long)((millis() - netLastFailMs) / 1000UL) : -1L;
            int queueRemaining = (pendingBefore > 0) ? (pendingBefore - 1) : 0;

            if (pkt.mpuOnline) {
                snprintf(
                    imuFieldsBuf,
                    sizeof(imuFieldsBuf),
                    "\"accel_x\":%.2f,\"accel_y\":%.2f,\"accel_z\":%.2f,\"acceleration\":%.2f,"
                    "\"gyro_x\":%.2f,\"gyro_y\":%.2f,\"gyro_z\":%.2f,\"gyro_magnitude\":%.2f,"
                    "\"imu_temp_c\":%.1f",
                    pkt.accelX, pkt.accelY, pkt.accelZ, pkt.accelMag,
                    pkt.gyroX, pkt.gyroY, pkt.gyroZ, pkt.gyroMag,
                    pkt.imuTempC
                );
            } else {
                snprintf(
                    imuFieldsBuf,
                    sizeof(imuFieldsBuf),
                    "\"accel_x\":null,\"accel_y\":null,\"accel_z\":null,\"acceleration\":null,"
                    "\"gyro_x\":null,\"gyro_y\":null,\"gyro_z\":null,\"gyro_magnitude\":null,"
                    "\"imu_temp_c\":null"
                );
            }

            int written = snprintf(
                jsonBuf,
                sizeof(jsonBuf),
                "{\"data_source\":\"hardware\",\"device_id\":\"%s\",\"firmware_version\":\"%s\","
                "\"co_raw\":%d,\"co_mv\":%d,\"methane_raw\":%d,\"methane_mv\":%d,"
                "\"water1_cm\":%.1f,\"water2_cm\":%.1f,\"water1_online\":%s,\"water2_online\":%s,"
                "\"mpu_online\":%s,\"imu_chip\":\"%s\",%s,\"fall_detected\":%s,"
                "\"rfid_online\":%s,\"worker_uid\":\"%s\",\"worker_present\":%s,"
                "\"gas_sensors_valid\":%s,\"water_sensors_valid\":%s,"
                "\"gas_danger\":%s,\"gas_warning\":%s,\"water_danger\":%s,\"water_warning\":%s,"
                "\"worker_emergency\":%s,\"sensor_fault\":%s,\"status\":\"%s\","
                "\"buzzer_on\":%s,\"fan_on\":%s,\"led_state\":\"%s\","
                "\"wifi_rssi\":%d,\"wifi_connected\":%s,\"last_http_status\":%d,"
                "\"upload_success_count\":%lu,\"upload_fail_count\":%lu,\"queue_depth\":%d,"
                "\"last_failure_age_sec\":%ld,\"last_upload_error\":\"%s\","
                "\"uptime_ms\":%lu,\"status_reason\":\"%s\"}",
                pkt.deviceId,
                FIRMWARE_VERSION,
                pkt.coRaw,
                pkt.coMv,
                pkt.methaneRaw,
                pkt.methaneMv,
                pkt.water1Online ? pkt.water1Cm : -1.0f,
                pkt.water2Online ? pkt.water2Cm : -1.0f,
                pkt.water1Online ? "true" : "false",
                pkt.water2Online ? "true" : "false",
                pkt.mpuOnline ? "true" : "false",
                cleanImuChip,
                imuFieldsBuf,
                pkt.fallDetected ? "true" : "false",
                pkt.rfidOnline ? "true" : "false",
                cleanUid,
                pkt.workerPresent ? "true" : "false",
                pkt.gasSensorsValid ? "true" : "false",
                pkt.waterSensorsValid ? "true" : "false",
                pkt.gasDanger ? "true" : "false",
                pkt.gasWarning ? "true" : "false",
                pkt.waterDanger ? "true" : "false",
                pkt.waterWarning ? "true" : "false",
                pkt.workerEmergency ? "true" : "false",
                pkt.sensorFault ? "true" : "false",
                pkt.safetyStatus,
                pkt.buzzerOn ? "true" : "false",
                pkt.fanOn ? "true" : "false",
                pkt.ledState,
                netWifiRssi,
                netWifiConnected ? "true" : "false",
                netLastHttpCode,
                netTotalUploaded,
                netTotalFailed,
                queueRemaining,
                failAgeSec,
                cleanLastErr,
                pkt.uptimeMs,
                cleanReason
            );

            if (written <= 0 || written >= (int)sizeof(jsonBuf)) {
                recordUploadFailure(-1, "Telemetry JSON payload overflow");
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (tqCount > 0) {
                        tqHead = (tqHead + 1) % OFFLINE_QUEUE_CAPACITY;
                        tqCount--;
                    }
                    xSemaphoreGive(netMutex);
                }
                continue;
            }

            int code = postJsonToBackend(BACKEND_BASE_URL TELEMETRY_ENDPOINT, jsonBuf, errBuf, sizeof(errBuf));

            if (code >= 200 && code < 300) {
                netLastHttpCode = code;
                netBackendOk = true;
                netTotalUploaded = netTotalUploaded + 1;
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (tqCount > 0) {
                        tqHead = (tqHead + 1) % OFFLINE_QUEUE_CAPACITY;
                        tqCount--;
                    }
                    pendingAfter = tqCount;
                    xSemaphoreGive(netMutex);
                }
                Serial.print(F("[CLOUD] POST /api/sensors -> HTTP "));
                Serial.print(code);
                Serial.print(F(" | Sent="));
                Serial.print(netTotalUploaded);
                Serial.print(F(" | Queue="));
                Serial.println(pendingAfter);
            } else if (code == 400 || code == 422) {
                recordUploadFailure(code, errBuf);
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (tqCount > 0) {
                        tqHead = (tqHead + 1) % OFFLINE_QUEUE_CAPACITY;
                        tqCount--;
                    }
                    xSemaphoreGive(netMutex);
                }
                Serial.print(F("[CLOUD] HTTP "));
                Serial.print(code);
                Serial.println(F(" schema rejection."));
                break;
            } else {
                recordUploadFailure(code, errBuf);
                Serial.print(F("[CLOUD] Upload failed (code="));
                Serial.print(code);
                Serial.println(F("). Kept in offline queue."));
                vTaskDelay(pdMS_TO_TICKS(2500));
                break;
            }
        }

        vTaskDelay(pdMS_TO_TICKS(150));
    }
}

// =====================================================================================
// 19. STANDALONE DIAGNOSTIC TEST RUNNERS (FIRMWARE_MODE 1, 2, 3)
// =====================================================================================
void runDiagnosticMPU() {
    if (!mpuOnline) {
        Serial.println(F("[DIAG IMU] OFFLINE. Probing..."));
        initializeMPU();
        delay(2000);
        return;
    }

    float ax, ay, az, gx, gy, gz, tempC;
    if (readImuSample(ax, ay, az, gx, gy, gz, tempC)) {
        float mag = sqrt(ax * ax + ay * ay + az * az);
        Serial.print(F("[IMU ")); Serial.print(imuChipName);
        Serial.print(F("] Accel X:")); Serial.print(ax, 2);
        Serial.print(F(" Y:")); Serial.print(ay, 2);
        Serial.print(F(" Z:")); Serial.print(az, 2);
        Serial.print(F(" | Mag:")); Serial.print(mag, 2);
        Serial.print(F(" | DieTemp:")); Serial.print(tempC, 1);
        Serial.println(F(" *C"));
    } else {
        mpuOnline = false;
    }
    delay(200);
}

void runDiagnosticUltrasonic() {
    Serial.println(F("--- [DIAGNOSTIC JSN-SR04T TEST] ---"));
    unsigned long dur1 = 0;
    UltrasonicDiagStatus diag1 = US_ERR_TIMEOUT;
    float d1 = readJsnSr04t(WATER1_TRIG, WATER1_ECHO, dur1, diag1);
    Serial.print(F("Sensor 1 (16/17): Pulse=")); Serial.print(dur1);
    Serial.print(F("us | ")); Serial.print(getUltrasonicDiagText(diag1));
    Serial.print(F(" | Dist=")); Serial.println(d1 > 0 ? String(d1, 2) + " cm" : "-1.0 cm");

    #if ENABLE_WATER2_SENSOR
    delay(150);
    unsigned long dur2 = 0;
    UltrasonicDiagStatus diag2 = US_ERR_TIMEOUT;
    float d2 = readJsnSr04t(WATER2_TRIG, WATER2_ECHO, dur2, diag2);
    Serial.print(F("Sensor 2 (25/26): Pulse=")); Serial.print(dur2);
    Serial.print(F("us | ")); Serial.print(getUltrasonicDiagText(diag2));
    Serial.print(F(" | Dist=")); Serial.println(d2 > 0 ? String(d2, 2) + " cm" : "-1.0 cm");
    #endif

    delay(1000);
}

void runDiagnosticRFID() {
    if (!rfidOnline) {
        Serial.println(F("[DIAG RFID] OFFLINE. Retrying..."));
        initializeRFID();
        delay(2000);
        return;
    }

    if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
        Serial.print(F("[RFID DIAG] Card UID: "));
        for (byte i = 0; i < rfid.uid.size; i++) {
            if (rfid.uid.uidByte[i] < 0x10) Serial.print("0");
            Serial.print(rfid.uid.uidByte[i], HEX);
            Serial.print(" ");
        }
        Serial.println();
        rfid.PICC_HaltA();
        rfid.PCD_StopCrypto1();
    }
    delay(100);
}
