/*
 * =====================================================================================
 *  SEWERGUARD - Intelligent Confined-Space Entry, Worker Monitoring & Rescue System
 * =====================================================================================
 *  Target Hardware : ESP32 Development Kit (esp32dev)
 *  Framework       : Arduino / PlatformIO (C++)
 *  Baud Rate       : 115200
 *  Version         : 2.3.0 (Real Hardware + Independent Safety + Wi-Fi/HTTPS Sync)
 *
 *  Sensors & Actuators (Preserved Conflict-Free GPIO Allocation):
 *   - IMU (MPU6050/6500): I2C (SDA: GPIO 21, SCL: GPIO 22) - Motion, Tilt, Fall Detection
 *   - JSN-SR04T #1      : Waterproof Ultrasonic (TRIG: GPIO 16, ECHO: GPIO 17 + Voltage Divider)
 *   - JSN-SR04T #2      : Waterproof Ultrasonic (TRIG: GPIO 4,  ECHO: GPIO 13 + Voltage Divider)
 *   - MFRC522 RFID      : SPI (SS: GPIO 5, RST: GPIO 27, SCK: GPIO 18, MISO: GPIO 19, MOSI: GPIO 23)
 *   - MQ-7 Gas          : Carbon Monoxide (Analog: GPIO 34 - ADC1_CH6, Wi-Fi safe)
 *   - MQ-4 Gas          : Methane (Analog: GPIO 35 - ADC1_CH7, Wi-Fi safe)
 *   - Status LEDs       : Red (GPIO 25), Yellow (GPIO 26), Blue/Safe (GPIO 33)
 *   - Audio Alert       : Buzzer (GPIO 32)
 *   - Actuator          : 12V DC Exhaust Fan via Active-LOW Relay (GPIO 14)
 *
 *  IMPORTANT SAFETY NOTICE:
 *   - All local safety decisions (LEDs, Buzzer, Fan Relay) execute on Core 1 in real time
 *     with ZERO dependence on Wi-Fi, internet, or the web dashboard.
 *   - Wi-Fi & HTTPS cloud transmission execute asynchronously on Core 0 with an offline
 *     circular reading queue so network latency or outages never block sensor monitoring.
 *   - Raw MQ ADC readings are NOT calibrated gas ppm and are NOT certified for real
 *     human-life sewer entry protection without certified gas calibration.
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
// 1. FIRMWARE MODE SELECTOR
// =====================================================================================
#define FIRMWARE_MODE 0   // 0: Full System, 1: IMU Diag, 2: Ultrasonic Diag, 3: RFID Diag

// =====================================================================================
// 2. PIN ASSIGNMENTS (Preserving Existing Hardware Map - Conflict-Free)
// =====================================================================================
// Analog Gas Sensors (ADC1 - Safe with SPI and Wi-Fi)
#define MQ7_PIN         34
#define MQ4_PIN         35

// JSN-SR04T Waterproof Ultrasonic Sensors
#define WATER1_TRIG     16
#define WATER1_ECHO     17
#define WATER2_TRIG     4
#define WATER2_ECHO     13

// IMU (MPU6050 / MPU6500) I2C Interface
#define SDA_PIN         21
#define SCL_PIN         22

// MFRC522 RFID Hardware VSPI Interface
#define RFID_SS         5
#define RFID_RST        27
#define RFID_SCK        18
#define RFID_MISO       19
#define RFID_MOSI       23

// Output Actuators and Indicators
#define RED_LED         25
#define YELLOW_LED      26
#define BLUE_LED        33   // SAFE status LED (Connect Green RGB channel here if using RGB LED)
#define BUZZER          32
#define RELAY_PIN       14

// Relay Logic (Standard Active-LOW 5V/12V relay modules)
#define RELAY_ACTIVE    LOW
#define RELAY_INACTIVE  HIGH

// =====================================================================================
// 3. FALL DETECTION & TIMING CONFIGURATION
// =====================================================================================
#define FALL_IMPACT_THRESHOLD   24.5f   // Acceleration spike threshold (~2.5g in m/s^2)
#define FALL_GYRO_THRESHOLD     2.2f    // Rotational angular velocity threshold (~126 deg/s)
#define REST_ACCEL_MIN          7.5f    // Normal 1g gravity lower bound post-impact (m/s^2)
#define REST_ACCEL_MAX          12.0f   // Normal 1g gravity upper bound post-impact (m/s^2)
#define REST_GYRO_MAX           1.0f    // Worker stationary threshold post-impact (rad/s)
#define REST_SETTLE_MS          600     // Stabilization delay after impact spike
#define REST_CONFIRM_WINDOW_MS  1500    // Immobile duration required to confirm a fall

// System Timing Intervals (Non-blocking Millis Scheduler)
#define TELEMETRY_INTERVAL_MS   2000    // Main reporting cycle interval (2.0 seconds)
#define FAST_MPU_INTERVAL_MS    50      // IMU sampling interval for impact detection (20 Hz)
#define ULTRASONIC_SPACING_MS   120     // Separation between Sensor 1 and Sensor 2 to prevent crosstalk
#define URGENT_ENQUEUE_MIN_MS   500     // Throttle urgent emergency packets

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
// 4. HARDWARE OBJECTS & STRUCTS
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
    US_ERR_OUT_OF_RANGE = 4
};

struct UltrasonicSensor {
    float distanceCm;
    unsigned long lastPulseUs;
    UltrasonicDiagStatus lastDiag;
    bool isOnline;
    uint8_t failStreak;
    uint8_t validStreak;
};

enum FallState {
    FALL_IDLE = 0,
    FALL_IMPACT_TRIGGERED = 1,
    FALL_VERIFYING_REST = 2,
    FALL_CONFIRMED = 3
};

struct TelemetryPacket {
    char deviceId[32];
    char workerUid[32];
    char imuChip[32];
    char safetyStatus[12];
    char ledState[12];
    char statusReason[192];
    int coRaw;
    int coMv;
    int methaneRaw;
    int methaneMv;
    float water1Cm;
    float water2Cm;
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
    bool gasDanger;
    bool gasWarning;
    bool waterDanger;
    bool waterWarning;
    bool workerEmergency;
    bool sensorFault;
    bool buzzerOn;
    bool fanOn;
    unsigned long uptimeMs;
};

struct RfidScanPacket {
    char uid[32];
};

// =====================================================================================
// 5. GLOBAL STATE VARIABLES
// =====================================================================================
// Gas Sensor Readings (12-bit ADC raw + calibrated mV at ADC pin + divider-scaled mV)
int coRaw = 0;
int coMv = 0;
int coSensorMv = 0;
int methaneRaw = 0;
int methaneMv = 0;
int methaneSensorMv = 0;
bool coFault = false;
bool methaneFault = false;

// Ultrasonic Sensor States
UltrasonicSensor water1State = {-1.0f, 0, US_ERR_TIMEOUT, false, 0, 0};
UltrasonicSensor water2State = {-1.0f, 0, US_ERR_TIMEOUT, false, 0, 0};

// IMU Readings & Identity
float accelX = 0.0f, accelY = 0.0f, accelZ = 9.8f;
float gyroX = 0.0f, gyroY = 0.0f, gyroZ = 0.0f;
float accelMagnitude = 9.8f;
float gyroMagnitude = 0.0f;
float mpuTemperature = 25.0f;

bool mpuOnline = false;
uint8_t mpuDetectedAddress = 0x68;
uint8_t mpuWhoAmI = 0x00;
ImuDriverMode imuDriverMode = IMU_NONE;
String imuChipName = "OFFLINE";
uint8_t mpuReadFailStreak = 0;

// RFID Health Status
bool rfidOnline = false;
byte rfidVersion = 0x00;

// Worker and Emergency Safety States
String workerUID = "NONE";
bool workerPresent = false;
bool fallDetected = false;
bool manualEmergencyActive = false;
FallState currentFallState = FALL_IDLE;
unsigned long impactTimestamp = 0;

// Evaluated Safety Flags & Actuator States
bool gasDanger = false;
bool gasWarning = false;
bool waterDanger = false;
bool waterWarning = false;
bool sensorDegraded = false;
bool buzzerOn = false;
bool fanOn = false;
String ledState = "BLUE";
String systemStatus = "SAFE";
String statusReason = "All connected sensors nominal";

// Non-blocking Cycle Timing Markers
unsigned long lastTelemetryTime = 0;
unsigned long lastMpuSampleTime = 0;
unsigned long lastMpuRetryTime = 0;
unsigned long ultrasonic2DueTime = 0;
bool waitingForUltrasonic2 = false;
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
volatile bool wifiForceReconnect = false;
volatile bool netWifiConnected = false;
volatile int netWifiRssi = 0;
volatile int netLastHttpCode = 0;
volatile bool netBackendOk = false;
volatile unsigned long netTotalUploaded = 0;
volatile unsigned long netTotalFailed = 0;

// =====================================================================================
// 6. FUNCTION DECLARATIONS
// =====================================================================================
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

float readJsnSr04t(uint8_t trigPin, uint8_t echoPin, unsigned long &outDurationUs, UltrasonicDiagStatus &outDiag);
void updateUltrasonicSensor(UltrasonicSensor &sensor, uint8_t trigPin, uint8_t echoPin);
const char* getUltrasonicDiagText(UltrasonicDiagStatus diag);

void readGasChannel(uint8_t pin, int &outRaw, int &outMv, int &outSensorMv, uint8_t samples = 10);
void evaluateSystemStatus();
void controlOutputs();
void printTelemetryAndJson();

void loadWifiCredentials();
void enqueueTelemetry();
void enqueueRfidScan(const String &uid);
void handleSerialCommands();
void networkTask(void *pvParameters);

// Diagnostic Mode Runners
void runDiagnosticMPU();
void runDiagnosticUltrasonic();
void runDiagnosticRFID();

// =====================================================================================
// 7. SETUP FUNCTION
// =====================================================================================
void setup() {
    Serial.begin(115200);
    delay(1000);

    Serial.println();
    Serial.println(F("===================================================="));
    Serial.println(F("       SEWERGUARD ESP32 - FIRMWARE v2.3.0           "));
    Serial.println(F(" Intelligent Confined-Space Worker Safety System   "));
    Serial.println(F("===================================================="));

    // Configure Actuators and Indicators (Safe Initial State)
    pinMode(RED_LED, OUTPUT);
    pinMode(YELLOW_LED, OUTPUT);
    pinMode(BLUE_LED, OUTPUT);
    pinMode(BUZZER, OUTPUT);
    pinMode(RELAY_PIN, OUTPUT);

    digitalWrite(RED_LED, LOW);
    digitalWrite(YELLOW_LED, LOW);
    digitalWrite(BLUE_LED, HIGH);
    digitalWrite(BUZZER, LOW);
    digitalWrite(RELAY_PIN, RELAY_INACTIVE);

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
    pinMode(WATER2_TRIG, OUTPUT);
    pinMode(WATER2_ECHO, INPUT);
    digitalWrite(WATER1_TRIG, LOW);
    digitalWrite(WATER2_TRIG, LOW);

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

    // Production Mode Hardware Initialization
    Serial.println(F("[SYSTEM] Initializing I2C & Scanning Bus..."));
    scanI2CBus();

    Serial.println(F("[SYSTEM] Initializing IMU Motion Sensor..."));
    initializeMPU();

    Serial.println(F("[SYSTEM] Initializing MFRC522 RFID Reader..."));
    initializeRFID();

    Serial.println(F("[SYSTEM] Testing JSN-SR04T Ultrasonic Sensor 1 (TRIG:16, ECHO:17)..."));
    updateUltrasonicSensor(water1State, WATER1_TRIG, WATER1_ECHO);
    delay(ULTRASONIC_SPACING_MS);

    Serial.println(F("[SYSTEM] Testing JSN-SR04T Ultrasonic Sensor 2 (TRIG:4, ECHO:13)..."));
    updateUltrasonicSensor(water2State, WATER2_TRIG, WATER2_ECHO);

    Serial.println(F("----------------------------------------------------"));
    Serial.println(F("INITIAL HARDWARE STATUS:"));
    Serial.print(F("IMU SENSOR  : "));
    if (mpuOnline) {
        Serial.print(F("ONLINE ["));
        Serial.print(imuChipName);
        Serial.print(F(" @ 0x"));
        Serial.print(mpuDetectedAddress, HEX);
        Serial.println(F("]"));
    } else {
        Serial.println(F("OFFLINE (Degraded mode active)"));
    }

    Serial.print(F("ULTRASONIC 1: "));
    if (water1State.isOnline) {
        Serial.print(F("ONLINE ("));
        Serial.print(water1State.distanceCm, 1);
        Serial.println(F(" cm)"));
    } else {
        Serial.print(F("OFFLINE ["));
        Serial.print(getUltrasonicDiagText(water1State.lastDiag));
        Serial.println(F("]"));
    }

    Serial.print(F("ULTRASONIC 2: "));
    if (water2State.isOnline) {
        Serial.print(F("ONLINE ("));
        Serial.print(water2State.distanceCm, 1);
        Serial.println(F(" cm)"));
    } else {
        Serial.print(F("OFFLINE ["));
        Serial.print(getUltrasonicDiagText(water2State.lastDiag));
        Serial.println(F("]"));
    }

    Serial.print(F("RFID READER : "));
    if (rfidOnline) {
        Serial.print(F("ONLINE (VersionReg: 0x"));
        Serial.print(rfidVersion, HEX);
        Serial.println(F(")"));
    } else {
        Serial.print(F("OFFLINE (VersionReg: 0x"));
        if (rfidVersion < 0x10) Serial.print("0");
        Serial.print(rfidVersion, HEX);
        Serial.println(F(")"));
    }

    // Initialize Wi-Fi & Background Network Task on Core 0
    // Sensor acquisition and local emergency automation stay strictly on Core 1.
    loadWifiCredentials();
    netMutex = xSemaphoreCreateMutex();
    if (netMutex != nullptr) {
        xTaskCreatePinnedToCore(
            networkTask,
            "SewerNetTask",
            12288,  // 12KB stack for WiFiClientSecure TLS + HTTPClient
            nullptr,
            1,
            nullptr,
            0       // Pin to Core 0 (Arduino loop runs on Core 1)
        );
        Serial.print(F("[CLOUD] Network sync task started on Core 0 -> "));
        Serial.print(F(BACKEND_BASE_URL));
        Serial.println(F(TELEMETRY_ENDPOINT));
    } else {
        Serial.println(F("[CLOUD] ERROR: Failed to create network mutex; running offline-only."));
    }

    Serial.println(F("===================================================="));
    Serial.println(F("System Monitoring Started."));
    Serial.println(F("Serial commands: 'r' = reset alarms | 'status' = net info"));
    Serial.println(F("                 'wifi:SSID,PASSWORD' = save Wi-Fi"));
    Serial.println(F("===================================================="));
}

// =====================================================================================
// 8. MAIN EXECUTION LOOP (CORE 1 - NON-BLOCKING REAL-TIME SAFETY)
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

    // 1. Non-blocking Serial Command Parser ('r', 'status', 'wifi:SSID,PASS')
    handleSerialCommands();

    // 2. Optional Physical Emergency Pushbutton (Active-LOW if wired)
    if (EMERGENCY_BTN_PIN >= 0 && digitalRead(EMERGENCY_BTN_PIN) == LOW) {
        if (!manualEmergencyActive) {
            manualEmergencyActive = true;
            Serial.println(F("[EMERGENCY] Physical SOS button pressed! Triggering DANGER."));
            evaluateSystemStatus();
            controlOutputs();
            enqueueTelemetry();
        }
    }

    // 3. High-Frequency IMU Movement & Fall Sampling (20 Hz / 50 ms)
    if (currentMillis - lastMpuSampleTime >= FAST_MPU_INTERVAL_MS) {
        lastMpuSampleTime = currentMillis;
        bool prevFall = fallDetected;
        updateMPUMovement();
        if (!prevFall && fallDetected) {
            // Immediate local emergency actuation (<50ms latency) without waiting for 2s cycle
            evaluateSystemStatus();
            controlOutputs();
            if (currentMillis - lastUrgentEnqueueTime >= URGENT_ENQUEUE_MIN_MS) {
                lastUrgentEnqueueTime = currentMillis;
                enqueueTelemetry();
            }
        }
    }

    // 4. Periodic Background Retry for IMU if Offline (Every 8 seconds)
    if (!mpuOnline && (currentMillis - lastMpuRetryTime >= 8000)) {
        lastMpuRetryTime = currentMillis;
        initializeMPU();
    }

    // 5. Non-blocking RFID Card Polling
    checkRFID();

    // 6. Phase A of Periodic Telemetry Cycle (Every 2000 ms): Gas + Ultrasonic #1
    if (!waitingForUltrasonic2 && (currentMillis - lastTelemetryTime >= TELEMETRY_INTERVAL_MS)) {
        lastTelemetryTime = currentMillis;

        readGasChannel(MQ7_PIN, coRaw, coMv, coSensorMv, 10);
        readGasChannel(MQ4_PIN, methaneRaw, methaneMv, methaneSensorMv, 10);

        updateUltrasonicSensor(water1State, WATER1_TRIG, WATER1_ECHO);

        // Non-blocking 120ms acoustic spacing before Ultrasonic #2
        ultrasonic2DueTime = currentMillis + ULTRASONIC_SPACING_MS;
        waitingForUltrasonic2 = true;
    }

    // 7. Phase B of Periodic Telemetry Cycle (120 ms later): Ultrasonic #2 + Safety + Queue
    if (waitingForUltrasonic2 && ((long)(currentMillis - ultrasonic2DueTime) >= 0)) {
        waitingForUltrasonic2 = false;

        updateUltrasonicSensor(water2State, WATER2_TRIG, WATER2_ECHO);

        // Local emergency decisions execute independently of Wi-Fi
        String prevStatus = systemStatus;
        evaluateSystemStatus();
        controlOutputs();

        // Emit Serial telemetry and queue HTTPS packet for Core 0
        printTelemetryAndJson();
        enqueueTelemetry();

        if (systemStatus == "DANGER" && prevStatus != "DANGER") {
            lastUrgentEnqueueTime = currentMillis;
        }
    }
}

// =====================================================================================
// 9. NON-BLOCKING SERIAL COMMAND HANDLER & WI-FI CREDENTIALS
// =====================================================================================
void loadWifiCredentials() {
    if (strcmp(WIFI_SSID, "YOUR_WIFI_SSID") != 0 && strlen(WIFI_SSID) > 0) {
        strncpy(activeWifiSsid, WIFI_SSID, sizeof(activeWifiSsid) - 1);
        activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
        strncpy(activeWifiPass, WIFI_PASSWORD, sizeof(activeWifiPass) - 1);
        activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
        return;
    }

    // Fallback to saved NVS credentials if header still has placeholder
    wifiPrefs.begin("sewerguard", true);
    String savedSsid = wifiPrefs.getString("ssid", "");
    String savedPass = wifiPrefs.getString("pass", "");
    wifiPrefs.end();

    if (savedSsid.length() > 0) {
        strncpy(activeWifiSsid, savedSsid.c_str(), sizeof(activeWifiSsid) - 1);
        activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
        strncpy(activeWifiPass, savedPass.c_str(), sizeof(activeWifiPass) - 1);
        activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
        Serial.print(F("[WIFI] Loaded saved credentials from NVS for SSID: "));
        Serial.println(activeWifiSsid);
    }
}

void processSerialCommand(const char *cmdRaw) {
    String cmd = String(cmdRaw);
    cmd.trim();
    if (cmd.length() == 0) return;

    if (cmd.equalsIgnoreCase("r") || cmd.equalsIgnoreCase("reset")) {
        resetAllAlarms();
    } else if (cmd.equalsIgnoreCase("status")) {
        int qDepth = 0;
        if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
            qDepth = tqCount;
            xSemaphoreGive(netMutex);
        }
        Serial.println(F("----------- CLOUD & DEVICE STATUS -----------"));
        Serial.print(F("Device ID     : ")); Serial.println(F(DEVICE_ID));
        Serial.print(F("Wi-Fi SSID    : ")); Serial.println(activeWifiSsid);
        Serial.print(F("Wi-Fi Link    : ")); Serial.println(netWifiConnected ? F("CONNECTED") : F("DISCONNECTED"));
        if (netWifiConnected) {
            Serial.print(F("IP Address    : ")); Serial.println(WiFi.localIP());
            Serial.print(F("RSSI          : ")); Serial.print(netWifiRssi); Serial.println(F(" dBm"));
        }
        Serial.print(F("Backend URL   : ")); Serial.println(F(BACKEND_BASE_URL TELEMETRY_ENDPOINT));
        Serial.print(F("Last HTTP Code: ")); Serial.println(netLastHttpCode);
        Serial.print(F("Queue Pending : ")); Serial.print(qDepth); Serial.print(F("/")); Serial.println(OFFLINE_QUEUE_CAPACITY);
        Serial.print(F("Uploaded / Err: ")); Serial.print(netTotalUploaded); Serial.print(F(" / ")); Serial.println(netTotalFailed);
        Serial.println(F("---------------------------------------------"));
    } else if (cmd.startsWith("wifi:") || cmd.startsWith("WIFI:")) {
        String body = cmd.substring(5);
        int commaIdx = body.indexOf(',');
        if (commaIdx <= 0) {
            Serial.println(F("[WIFI] Invalid format. Use: wifi:SSID,PASSWORD"));
            return;
        }
        String newSsid = body.substring(0, commaIdx);
        String newPass = body.substring(commaIdx + 1);
        newSsid.trim();
        newPass.trim();

        wifiPrefs.begin("sewerguard", false);
        wifiPrefs.putString("ssid", newSsid);
        wifiPrefs.putString("pass", newPass);
        wifiPrefs.end();

        if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
            strncpy(activeWifiSsid, newSsid.c_str(), sizeof(activeWifiSsid) - 1);
            activeWifiSsid[sizeof(activeWifiSsid) - 1] = '\0';
            strncpy(activeWifiPass, newPass.c_str(), sizeof(activeWifiPass) - 1);
            activeWifiPass[sizeof(activeWifiPass) - 1] = '\0';
            wifiForceReconnect = true;
            xSemaphoreGive(netMutex);
        }
        Serial.print(F("[WIFI] Saved new credentials for SSID: "));
        Serial.println(newSsid);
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
        } else if (serialCmdLen < sizeof(serialCmdBuf) - 1) {
            serialCmdBuf[serialCmdLen++] = ch;
        }
    }

    // Handle single-key 'r' sent without newline after 150ms idle
    if (serialCmdLen == 1 && (serialCmdBuf[0] == 'r' || serialCmdBuf[0] == 'R')) {
        if (millis() - lastSerialCharMs >= 150) {
            serialCmdBuf[1] = '\0';
            processSerialCommand(serialCmdBuf);
            serialCmdLen = 0;
        }
    }
}

// =====================================================================================
// 10. I2C HELPERS & IMU (MPU6050 / MPU6500) INITIALIZATION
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

void scanI2CBus() {
    Wire.begin(SDA_PIN, SCL_PIN);
    Wire.setClock(100000);
    delay(50);

    Serial.println(F("[I2C] Scanning I2C bus (SDA: GPIO 21, SCL: GPIO 22)..."));
    byte foundCount = 0;

    for (byte addr = 1; addr < 127; addr++) {
        Wire.beginTransmission(addr);
        byte error = Wire.endTransmission();

        if (error == 0) {
            Serial.print(F("  -> Detected I2C device at address 0x"));
            if (addr < 16) Serial.print("0");
            Serial.print(addr, HEX);
            if (addr == 0x68 || addr == 0x69) {
                Serial.print(F(" (IMU candidate)"));
            }
            Serial.println();
            foundCount++;
        }
    }

    if (foundCount == 0) {
        Serial.println(F("  [!] WARNING: No I2C devices responded! Check VCC, GND, SDA(21), SCL(22)."));
    } else {
        Serial.print(F("  [I2C] Scan finished. Total devices detected: "));
        Serial.println(foundCount);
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
        Serial.println(F("[IMU] ERROR: Register readback failed."));
        return false;
    }

    if ((chkPwr & 0x40) != 0 || (chkGyro & 0x18) != 0x08 || (chkAccel & 0x18) != 0x10) {
        Serial.print(F("[IMU] ERROR: Register verification mismatch! PWR:0x"));
        Serial.print(chkPwr, HEX);
        Serial.print(F(" GYRO:0x")); Serial.print(chkGyro, HEX);
        Serial.print(F(" ACCEL:0x")); Serial.println(chkAccel, HEX);
        return false;
    }

    return true;
}

bool initializeMPU() {
    Wire.begin(SDA_PIN, SCL_PIN);
    Wire.setClock(100000);
    delay(50);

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
        Serial.println(F("[IMU] ERROR: No I2C response at 0x68 or 0x69!"));
        return false;
    }

    if (!i2cReadBytes(mpuDetectedAddress, IMU_REG_WHO_AM_I, 1, &mpuWhoAmI)) {
        mpuOnline = false;
        imuDriverMode = IMU_NONE;
        imuChipName = "OFFLINE";
        Serial.println(F("[IMU] ERROR: Failed to read WHO_AM_I (0x75)."));
        return false;
    }

    Serial.print(F("[IMU] Found device at 0x"));
    Serial.print(mpuDetectedAddress, HEX);
    Serial.print(F(" | WHO_AM_I (0x75): 0x"));
    if (mpuWhoAmI < 0x10) Serial.print("0");
    Serial.println(mpuWhoAmI, HEX);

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
            Serial.println(F("[IMU] ERROR: Adafruit_MPU6050 begin() failed on 0x68."));
            return false;
        }
    } else if (mpuWhoAmI == 0x70 || mpuWhoAmI == 0x71 || mpuWhoAmI == 0x73) {
        Serial.println(F("[IMU] Detected MPU-6500 / Compatible IMU (WHO_AM_I != 0x68)."));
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
        Serial.print(F("[IMU] ERROR: Unsupported WHO_AM_I 0x"));
        Serial.print(mpuWhoAmI, HEX);
        Serial.println(F(". Refusing to mark as MPU6050."));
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

        Serial.print(F("[IMU] Initialized & Verified Live Data: "));
        Serial.print(imuChipName);
        Serial.println(F(" -> ONLINE"));
        return true;
    } else {
        mpuOnline = false;
        imuDriverMode = IMU_NONE;
        Serial.println(F("[IMU] ERROR: Live sensor data read verification failed -> OFFLINE"));
        return false;
    }
}

bool readImuSample(float &ax, float &ay, float &az, float &gx, float &gy, float &gz, float &tempC) {
    if (imuDriverMode == IMU_ADAFRUIT_MPU6050) {
        Wire.beginTransmission(mpuDetectedAddress);
        if (Wire.endTransmission() != 0) {
            return false;
        }
        sensors_event_t a, g, temp;
        mpu.getEvent(&a, &g, &temp);
        if (isnan(a.acceleration.x) || isnan(g.gyro.x) || isnan(temp.temperature)) {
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
        return;
    }

    float ax, ay, az, gx, gy, gz, tempC;
    if (!readImuSample(ax, ay, az, gx, gy, gz, tempC)) {
        mpuReadFailStreak++;
        if (mpuReadFailStreak >= 5) {
            mpuOnline = false;
            imuDriverMode = IMU_NONE;
            imuChipName = "DISCONNECTED";
            Serial.println(F("[IMU] ERROR: Lost I2C communication -> Marked OFFLINE."));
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
                Serial.println();
                Serial.println(F(">>> [FALL MONITOR] Impact event detected! Monitoring worker stability... <<<"));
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
                Serial.println(F(">>> [FALL MONITOR] Worker active after impact. False alarm dismissed. <<<"));
            } else if (accelMagnitude >= REST_ACCEL_MIN && accelMagnitude <= REST_ACCEL_MAX && gyroMagnitude <= REST_GYRO_MAX) {
                if (now - impactTimestamp >= REST_CONFIRM_WINDOW_MS) {
                    currentFallState = FALL_CONFIRMED;
                    fallDetected = true;
                    Serial.println();
                    Serial.println(F("****************************************************************"));
                    Serial.println(F("  [EMERGENCY] FALL CONFIRMED! WORKER IMMOBILE POST-IMPACT!"));
                    Serial.println(F("  Triggering Rescue Alert. Press 'r' or scan RFID to clear."));
                    Serial.println(F("****************************************************************"));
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
    Serial.println(F("[SYSTEM] Fall and manual alarms reset to NORMAL."));
    evaluateSystemStatus();
    controlOutputs();
    enqueueTelemetry();
}

// =====================================================================================
// 12. JSN-SR04T ULTRASONIC SENSOR DRIVER
// =====================================================================================
const char* getUltrasonicDiagText(UltrasonicDiagStatus diag) {
    switch (diag) {
        case US_OK:                  return "OK";
        case US_ERR_ECHO_STUCK_HIGH: return "ECHO STUCK HIGH (Check divider/short)";
        case US_ERR_TIMEOUT:         return "TIMEOUT 0us (Check 5V VCC, TRIG/ECHO, R27 pad)";
        case US_ERR_BLIND_ZONE:      return "BLIND ZONE (<20cm)";
        case US_ERR_OUT_OF_RANGE:    return "OUT OF RANGE (>450cm)";
        default:                     return "UNKNOWN";
    }
}

float readJsnSr04t(uint8_t trigPin, uint8_t echoPin, unsigned long &outDurationUs, UltrasonicDiagStatus &outDiag) {
    outDurationUs = 0;

    if (digitalRead(echoPin) == HIGH) {
        outDiag = US_ERR_ECHO_STUCK_HIGH;
        return -1.0f;
    }

    digitalWrite(trigPin, LOW);
    delayMicroseconds(5);

    // 30 microsecond trigger pulse (JSN-SR04T requires >= 20 us)
    digitalWrite(trigPin, HIGH);
    delayMicroseconds(30);
    digitalWrite(trigPin, LOW);

    outDurationUs = pulseIn(echoPin, HIGH, 35000UL);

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
        sensor.distanceCm = reading;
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
        }
    }
}

// =====================================================================================
// 13. ANALOG GAS SENSOR DRIVER (Multi-Sample Raw ADC + Calibrated mV + Divider Math)
// =====================================================================================
void readGasChannel(uint8_t pin, int &outRaw, int &outMv, int &outSensorMv, uint8_t samples) {
    long rawSum = 0;
    long mvSum = 0;
    for (uint8_t i = 0; i < samples; i++) {
        rawSum += analogRead(pin);
        mvSum += analogReadMilliVolts(pin);
        delayMicroseconds(150);
    }
    outRaw = (int)(rawSum / samples);
    outMv = (int)(mvSum / samples);
    outSensorMv = (int)roundf((float)outMv * MQ_VDIV_SCALE);
}

// =====================================================================================
// 14. MFRC522 RFID WORKER IDENTIFICATION
// =====================================================================================
void initializeRFID() {
    Serial.print(F("[RFID] Binding Hardware VSPI -> SCK:"));
    Serial.print(RFID_SCK);
    Serial.print(F(" MISO:")); Serial.print(RFID_MISO);
    Serial.print(F(" MOSI:")); Serial.print(RFID_MOSI);
    Serial.print(F(" SS:")); Serial.print(RFID_SS);
    Serial.print(F(" RST:")); Serial.println(RFID_RST);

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

    Serial.print(F("[RFID] VersionReg (0x37): 0x"));
    if (rfidVersion < 0x10) Serial.print("0");
    Serial.print(rfidVersion, HEX);
    Serial.print(F(" | TxControlReg (0x14): 0x"));
    if (txControl < 0x10) Serial.print("0");
    Serial.println(txControl, HEX);

    if (rfidVersion == 0x00 || rfidVersion == 0xFF || ((txControl & 0x03) != 0x03)) {
        rfidOnline = false;
        Serial.println(F("[RFID] MFRC522: OFFLINE - SPI communication unsuccessful!"));
        if (rfidVersion == 0x00) {
            Serial.println(F("       Diag (0x00): Check 3.3V power, RST pin (GPIO 27), or SCK/MISO."));
        } else if (rfidVersion == 0xFF) {
            Serial.println(F("       Diag (0xFF): Check MOSI (GPIO 23), MISO (19), SS (5), and GND."));
        } else {
            Serial.println(F("       Diag: Antenna control register write verification failed."));
        }
    } else {
        rfidOnline = true;
        Serial.print(F("[RFID] MFRC522: ONLINE (Chip Version: 0x"));
        Serial.print(rfidVersion, HEX);
        Serial.println(F(")"));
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

    workerUID = newUID;
    workerPresent = true;

    Serial.print(F("[RFID] Worker Badge Detected! UID: "));
    Serial.println(workerUID);

    enqueueRfidScan(workerUID);

    if (fallDetected || manualEmergencyActive) {
        resetAllAlarms();
    } else {
        evaluateSystemStatus();
        controlOutputs();
        enqueueTelemetry();
    }

    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
}

// =====================================================================================
// 15. SYSTEM SAFETY STATUS LOGIC (100% LOCAL & INDEPENDENT)
// =====================================================================================
void evaluateSystemStatus() {
    coFault = (coRaw <= MQ_MIN_VALID_RAW);
    methaneFault = (methaneRaw <= MQ_MIN_VALID_RAW);

    gasDanger = (coRaw >= CO_DANGER_RAW) || (methaneRaw >= METHANE_DANGER_RAW);
    gasWarning = (coRaw >= CO_WARNING_RAW) || (methaneRaw >= METHANE_WARNING_RAW);

    waterDanger = false;
    if (water1State.isOnline && water1State.distanceCm > 0.0f && water1State.distanceCm < WATER_DANGER_CM) {
        waterDanger = true;
    }
    if (water2State.isOnline && water2State.distanceCm > 0.0f && water2State.distanceCm < WATER_DANGER_CM) {
        waterDanger = true;
    }

    waterWarning = false;
    if (water1State.isOnline && water1State.distanceCm > 0.0f && water1State.distanceCm < WATER_WARNING_CM) {
        waterWarning = true;
    }
    if (water2State.isOnline && water2State.distanceCm > 0.0f && water2State.distanceCm < WATER_WARNING_CM) {
        waterWarning = true;
    }

    // Critical safety rule: Unverified, faulted, or offline sensors must NEVER produce SAFE
    sensorDegraded = (!mpuOnline) || (!water1State.isOnline) || (!water2State.isOnline) || coFault || methaneFault;

    String reason = "";
    auto appendReason = [&](const String &part) {
        if (reason.length() > 0) reason += "; ";
        reason += part;
    };

    if (manualEmergencyActive) appendReason("Manual SOS activated");
    if (fallDetected) appendReason("IMU fall / post-impact immobility detected");
    if (coRaw >= CO_DANGER_RAW) appendReason("MQ-7 CO critical ADC (" + String(coRaw) + ")");
    else if (coRaw >= CO_WARNING_RAW) appendReason("MQ-7 CO warning ADC (" + String(coRaw) + ")");
    if (methaneRaw >= METHANE_DANGER_RAW) appendReason("MQ-4 Methane critical ADC (" + String(methaneRaw) + ")");
    else if (methaneRaw >= METHANE_WARNING_RAW) appendReason("MQ-4 Methane warning ADC (" + String(methaneRaw) + ")");

    if (waterDanger) {
        appendReason("Critical water clearance (W1=" + String(water1State.distanceCm, 1) + "cm, W2=" + String(water2State.distanceCm, 1) + "cm)");
    } else if (waterWarning) {
        appendReason("Rising water clearance (W1=" + String(water1State.distanceCm, 1) + "cm, W2=" + String(water2State.distanceCm, 1) + "cm)");
    }

    if (sensorDegraded) {
        if (!mpuOnline) appendReason("IMU offline");
        if (!water1State.isOnline) appendReason("Ultrasonic 1 offline");
        if (!water2State.isOnline) appendReason("Ultrasonic 2 offline");
        if (coFault) appendReason("MQ-7 0mV/disconnected");
        if (methaneFault) appendReason("MQ-4 0mV/disconnected");
    }

    if (manualEmergencyActive || fallDetected || gasDanger || waterDanger) {
        systemStatus = "DANGER";
    } else if (gasWarning || waterWarning || sensorDegraded) {
        systemStatus = "CAUTION";
    } else {
        systemStatus = "SAFE";
        reason = "All connected hardware sensors within configured thresholds";
    }

    statusReason = reason;
}

// =====================================================================================
// 16. OUTPUT CONTROL (LEDs, Buzzer, Exhaust Fan Relay)
// =====================================================================================
void controlOutputs() {
    digitalWrite(RED_LED, LOW);
    digitalWrite(YELLOW_LED, LOW);
    digitalWrite(BLUE_LED, LOW);

    if (systemStatus == "DANGER") {
        digitalWrite(RED_LED, HIGH);
        digitalWrite(BUZZER, HIGH);
        buzzerOn = true;
        ledState = "RED";
    } else if (systemStatus == "CAUTION") {
        digitalWrite(YELLOW_LED, HIGH);
        digitalWrite(BUZZER, LOW);
        buzzerOn = false;
        ledState = "YELLOW";
    } else {
        digitalWrite(BLUE_LED, HIGH);
        digitalWrite(BUZZER, LOW);
        buzzerOn = false;
        ledState = "BLUE";
    }

    bool fanRequired = gasWarning || gasDanger;
    #if FAN_ON_ALL_DANGER
    if (systemStatus == "DANGER") {
        fanRequired = true;
    }
    #endif
    fanOn = fanRequired;
    digitalWrite(RELAY_PIN, fanOn ? RELAY_ACTIVE : RELAY_INACTIVE);
}

// =====================================================================================
// 17. TELEMETRY & DEDICATED SINGLE-LINE JSON SERIAL OUTPUT
// =====================================================================================
void printTelemetryAndJson() {
    int pendingQ = 0;
    if (netMutex && xSemaphoreTake(netMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
        pendingQ = tqCount;
        xSemaphoreGive(netMutex);
    }

    Serial.println();
    Serial.println(F("----------------------------------------------------"));
    Serial.println(F("SENSOR READINGS:"));

    Serial.print(F("CO RAW       : ")); Serial.print(coRaw);
    Serial.print(F(" (ADC=")); Serial.print(coMv);
    Serial.print(F(" mV, Sensor~=")); Serial.print(coSensorMv); Serial.print(F(" mV)"));
    if (coFault) Serial.print(F(" [DIAG: <=10 raw - check MQ-7 A0/5V]"));
    Serial.println();

    Serial.print(F("METHANE RAW  : ")); Serial.print(methaneRaw);
    Serial.print(F(" (ADC=")); Serial.print(methaneMv);
    Serial.print(F(" mV, Sensor~=")); Serial.print(methaneSensorMv); Serial.print(F(" mV)"));
    if (methaneFault) Serial.print(F(" [DIAG: <=10 raw - check MQ-4 A0/5V]"));
    Serial.println();

    Serial.print(F("WATER 1      : "));
    if (water1State.isOnline) {
        Serial.print(water1State.distanceCm, 1);
        Serial.print(F(" cm [ONLINE, "));
        Serial.print(water1State.lastPulseUs);
        Serial.println(F(" us]"));
    } else {
        Serial.print(F("OFFLINE ["));
        Serial.print(getUltrasonicDiagText(water1State.lastDiag));
        Serial.print(F(", pulse=")); Serial.print(water1State.lastPulseUs); Serial.println(F(" us]"));
    }

    Serial.print(F("WATER 2      : "));
    if (water2State.isOnline) {
        Serial.print(water2State.distanceCm, 1);
        Serial.print(F(" cm [ONLINE, "));
        Serial.print(water2State.lastPulseUs);
        Serial.println(F(" us]"));
    } else {
        Serial.print(F("OFFLINE ["));
        Serial.print(getUltrasonicDiagText(water2State.lastDiag));
        Serial.print(F(", pulse=")); Serial.print(water2State.lastPulseUs); Serial.println(F(" us]"));
    }

    Serial.print(F("IMU CHIP     : ")); Serial.println(mpuOnline ? imuChipName : String("OFFLINE"));
    Serial.print(F("ACCELERATION : X=")); Serial.print(accelX, 2);
    Serial.print(F(" Y=")); Serial.print(accelY, 2);
    Serial.print(F(" Z=")); Serial.print(accelZ, 2);
    Serial.print(F(" | Mag: ")); Serial.print(accelMagnitude, 2);
    Serial.println(F(" m/s^2"));

    Serial.print(F("GYROSCOPE    : X=")); Serial.print(gyroX, 2);
    Serial.print(F(" Y=")); Serial.print(gyroY, 2);
    Serial.print(F(" Z=")); Serial.print(gyroZ, 2);
    Serial.println(F(" rad/s"));

    Serial.print(F("IMU DIE TEMP : ")); Serial.print(mpuTemperature, 1); Serial.println(F(" *C (chip temp, not ambient)"));

    Serial.println();
    Serial.print(F("RFID STATUS  : ")); Serial.println(rfidOnline ? F("ONLINE") : F("OFFLINE"));
    Serial.print(F("WORKER UID   : ")); Serial.println(workerUID);
    Serial.print(F("WORKER PRESENT: ")); Serial.println(workerPresent ? F("YES") : F("NO"));
    Serial.print(F("FALL DETECTED: ")); Serial.println(fallDetected ? F("YES [EMERGENCY]") : F("NO"));
    Serial.print(F("BUZZER / FAN : ")); Serial.print(buzzerOn ? F("ON") : F("OFF"));
    Serial.print(F(" / ")); Serial.println(fanOn ? F("ON") : F("OFF"));
    Serial.print(F("SYSTEM STATUS: ")); Serial.print(systemStatus);
    Serial.print(F(" (LED=")); Serial.print(ledState); Serial.println(F(")"));
    Serial.print(F("CLOUD LINK   : Wi-Fi=")); Serial.print(netWifiConnected ? F("ONLINE") : F("OFFLINE"));
    if (netWifiConnected) {
        Serial.print(F(" (")); Serial.print(netWifiRssi); Serial.print(F(" dBm)"));
    }
    Serial.print(F(" | HTTP=")); Serial.print(netLastHttpCode);
    Serial.print(F(" | Queue=")); Serial.println(pendingQ);
    Serial.println(F("----------------------------------------------------"));

    // Dedicated Single-Line JSON
    Serial.print(F("{\"device_id\":\"")); Serial.print(F(DEVICE_ID));
    Serial.print(F("\",\"co_raw\":")); Serial.print(coRaw);
    Serial.print(F(",\"co_mv\":")); Serial.print(coMv);
    Serial.print(F(",\"methane_raw\":")); Serial.print(methaneRaw);
    Serial.print(F(",\"methane_mv\":")); Serial.print(methaneMv);

    Serial.print(F(",\"water1_cm\":"));
    if (water1State.isOnline) Serial.print(water1State.distanceCm, 1); else Serial.print(F("-1.0"));

    Serial.print(F(",\"water2_cm\":"));
    if (water2State.isOnline) Serial.print(water2State.distanceCm, 1); else Serial.print(F("-1.0"));

    Serial.print(F(",\"water1_online\":")); Serial.print(water1State.isOnline ? F("true") : F("false"));
    Serial.print(F(",\"water2_online\":")); Serial.print(water2State.isOnline ? F("true") : F("false"));
    Serial.print(F(",\"mpu_online\":")); Serial.print(mpuOnline ? F("true") : F("false"));
    Serial.print(F(",\"rfid_online\":")); Serial.print(rfidOnline ? F("true") : F("false"));

    Serial.print(F(",\"acceleration\":")); Serial.print(accelMagnitude, 2);
    Serial.print(F(",\"gyro_x\":")); Serial.print(gyroX, 2);
    Serial.print(F(",\"gyro_y\":")); Serial.print(gyroY, 2);
    Serial.print(F(",\"gyro_z\":")); Serial.print(gyroZ, 2);
    Serial.print(F(",\"imu_temp_c\":")); Serial.print(mpuTemperature, 1);

    Serial.print(F(",\"worker_uid\":\"")); Serial.print(workerUID); Serial.print(F("\""));
    Serial.print(F(",\"worker_present\":")); Serial.print(workerPresent ? F("true") : F("false"));
    Serial.print(F(",\"fall_detected\":")); Serial.print(fallDetected ? F("true") : F("false"));
    Serial.print(F(",\"buzzer_on\":")); Serial.print(buzzerOn ? F("true") : F("false"));
    Serial.print(F(",\"fan_on\":")); Serial.print(fanOn ? F("true") : F("false"));
    Serial.print(F(",\"wifi_connected\":")); Serial.print(netWifiConnected ? F("true") : F("false"));
    Serial.print(F(",\"status\":\"")); Serial.print(systemStatus); Serial.println(F("\"}"));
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
    strncpy(pkt.imuChip, (mpuOnline ? imuChipName.c_str() : "OFFLINE"), sizeof(pkt.imuChip) - 1);
    strncpy(pkt.safetyStatus, systemStatus.c_str(), sizeof(pkt.safetyStatus) - 1);
    strncpy(pkt.ledState, ledState.c_str(), sizeof(pkt.ledState) - 1);
    strncpy(pkt.statusReason, statusReason.c_str(), sizeof(pkt.statusReason) - 1);

    pkt.coRaw = coRaw;
    pkt.coMv = coMv;
    pkt.methaneRaw = methaneRaw;
    pkt.methaneMv = methaneMv;
    pkt.water1Cm = water1State.isOnline ? water1State.distanceCm : -1.0f;
    pkt.water2Cm = water2State.isOnline ? water2State.distanceCm : -1.0f;
    pkt.water1Online = water1State.isOnline;
    pkt.water2Online = water2State.isOnline;
    pkt.mpuOnline = mpuOnline;
    pkt.accelX = accelX;
    pkt.accelY = accelY;
    pkt.accelZ = accelZ;
    pkt.accelMag = accelMagnitude;
    pkt.gyroX = gyroX;
    pkt.gyroY = gyroY;
    pkt.gyroZ = gyroZ;
    pkt.gyroMag = gyroMagnitude;
    pkt.imuTempC = mpuTemperature;
    pkt.fallDetected = fallDetected;
    pkt.rfidOnline = rfidOnline;
    pkt.workerPresent = workerPresent;
    pkt.gasDanger = gasDanger;
    pkt.gasWarning = gasWarning;
    pkt.waterDanger = waterDanger;
    pkt.waterWarning = waterWarning;
    pkt.workerEmergency = fallDetected || manualEmergencyActive;
    pkt.sensorFault = sensorDegraded;
    pkt.buzzerOn = buzzerOn;
    pkt.fanOn = fanOn;
    pkt.uptimeMs = millis();

    if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
        if (tqCount >= OFFLINE_QUEUE_CAPACITY) {
            // Circular buffer overwrite oldest entry when underground outage exceeds capacity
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

static int postJsonToBackend(const char *url, const char *jsonPayload) {
    HTTPClient http;
    http.setTimeout(HTTP_TIMEOUT_MS);
    http.setReuse(false);

    bool isHttps = (strncmp(url, "https://", 8) == 0);
    int httpCode = -1;

    if (isHttps) {
        WiFiClientSecure secureClient;
        secureClient.setInsecure();
        secureClient.setTimeout((HTTP_TIMEOUT_MS + 999) / 1000);
        if (http.begin(secureClient, url)) {
            http.addHeader("Content-Type", "application/json");
            httpCode = http.POST((uint8_t *)jsonPayload, strlen(jsonPayload));
            if (httpCode == 422 || httpCode == 400) {
                String errBody = http.getString();
                Serial.print(F("[HTTP] Validation error body: "));
                Serial.println(errBody);
            }
            http.end();
        }
    } else {
        WiFiClient plainClient;
        if (http.begin(plainClient, url)) {
            http.addHeader("Content-Type", "application/json");
            httpCode = http.POST((uint8_t *)jsonPayload, strlen(jsonPayload));
            if (httpCode == 422 || httpCode == 400) {
                String errBody = http.getString();
                Serial.print(F("[HTTP] Validation error body: "));
                Serial.println(errBody);
            }
            http.end();
        }
    }
    return httpCode;
}

void networkTask(void *pvParameters) {
    (void)pvParameters;

    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.setSleep(false);

    unsigned long lastWifiAttempt = 0;
    unsigned long wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
    unsigned long lastPlaceholderNotice = 0;
    bool prevWifiConnected = false;

    char jsonBuf[1024];
    char cleanReason[192];
    char cleanImuChip[32];
    char cleanUid[32];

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
            unsigned long now = millis();
            if (now - lastPlaceholderNotice >= 30000UL || lastPlaceholderNotice == 0) {
                lastPlaceholderNotice = now;
                Serial.println(F("[WIFI] Wi-Fi not configured. Set WIFI_SSID in firmware/include/wifi_config.h or send: wifi:SSID,PASSWORD"));
            }
            vTaskDelay(pdMS_TO_TICKS(500));
            continue;
        }

        if (forceReconn) {
            WiFi.disconnect(false);
            vTaskDelay(pdMS_TO_TICKS(100));
            lastWifiAttempt = 0;
            wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
        }

        if (WiFi.status() != WL_CONNECTED) {
            if (prevWifiConnected) {
                prevWifiConnected = false;
                netWifiConnected = false;
                Serial.println(F("[WIFI] Connection lost. Local safety continues; buffering readings."));
            }

            unsigned long now = millis();
            if (lastWifiAttempt == 0 || (now - lastWifiAttempt >= wifiBackoffMs)) {
                lastWifiAttempt = now;
                Serial.print(F("[WIFI] Connecting to SSID: "));
                Serial.println(ssidLocal);
                WiFi.begin(ssidLocal, passLocal);
                wifiBackoffMs = min(wifiBackoffMs * 2UL, WIFI_RECONNECT_MAX_MS);
            }
            vTaskDelay(pdMS_TO_TICKS(500));
            continue;
        }

        if (!prevWifiConnected) {
            prevWifiConnected = true;
            wifiBackoffMs = WIFI_RECONNECT_MIN_MS;
            Serial.print(F("[WIFI] Connected! IP: "));
            Serial.print(WiFi.localIP());
            Serial.print(F(" | RSSI: "));
            Serial.print(WiFi.RSSI());
            Serial.println(F(" dBm"));
        }

        netWifiConnected = true;
        netWifiRssi = WiFi.RSSI();

        // 1. Drain queued RFID scans first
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
            int code = postJsonToBackend(BACKEND_BASE_URL RFID_SCAN_ENDPOINT, jsonBuf);
            if (code >= 200 && code < 300) {
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (rqCount > 0) {
                        rqHead = (rqHead + 1) % RFID_QUEUE_CAPACITY;
                        rqCount--;
                    }
                    xSemaphoreGive(netMutex);
                }
                Serial.print(F("[CLOUD] RFID scan uploaded (HTTP "));
                Serial.print(code);
                Serial.println(F(")"));
            } else if (code == 400 || code == 422) {
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (rqCount > 0) {
                        rqHead = (rqHead + 1) % RFID_QUEUE_CAPACITY;
                        rqCount--;
                    }
                    xSemaphoreGive(netMutex);
                }
            } else {
                vTaskDelay(pdMS_TO_TICKS(2000));
                continue;
            }
        }

        // 2. Drain queued telemetry packets (up to 3 per pass)
        for (int batch = 0; batch < 3; batch++) {
            bool hasPkt = false;
            TelemetryPacket pkt;
            int pendingAfter = 0;

            if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                if (tqCount > 0) {
                    pkt = telemetryQueue[tqHead];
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

            snprintf(
                jsonBuf,
                sizeof(jsonBuf),
                "{\"data_source\":\"hardware\",\"device_id\":\"%s\",\"firmware_version\":\"%s\","
                "\"co_raw\":%d,\"co_mv\":%d,\"methane_raw\":%d,\"methane_mv\":%d,"
                "\"water1_cm\":%.1f,\"water2_cm\":%.1f,\"water1_online\":%s,\"water2_online\":%s,"
                "\"mpu_online\":%s,\"imu_chip\":\"%s\","
                "\"accel_x\":%.2f,\"accel_y\":%.2f,\"accel_z\":%.2f,\"acceleration\":%.2f,"
                "\"gyro_x\":%.2f,\"gyro_y\":%.2f,\"gyro_z\":%.2f,\"gyro_magnitude\":%.2f,"
                "\"imu_temp_c\":%.1f,\"fall_detected\":%s,"
                "\"rfid_online\":%s,\"worker_uid\":\"%s\",\"worker_present\":%s,"
                "\"gas_danger\":%s,\"gas_warning\":%s,\"water_danger\":%s,\"water_warning\":%s,"
                "\"worker_emergency\":%s,\"sensor_fault\":%s,\"status\":\"%s\","
                "\"buzzer_on\":%s,\"fan_on\":%s,\"led_state\":\"%s\","
                "\"wifi_rssi\":%d,\"uptime_ms\":%lu,\"status_reason\":\"%s\"}",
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
                pkt.accelX,
                pkt.accelY,
                pkt.accelZ,
                pkt.accelMag,
                pkt.gyroX,
                pkt.gyroY,
                pkt.gyroZ,
                pkt.gyroMag,
                pkt.imuTempC,
                pkt.fallDetected ? "true" : "false",
                pkt.rfidOnline ? "true" : "false",
                cleanUid,
                pkt.workerPresent ? "true" : "false",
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
                pkt.uptimeMs,
                cleanReason
            );

            int code = postJsonToBackend(BACKEND_BASE_URL TELEMETRY_ENDPOINT, jsonBuf);
            netLastHttpCode = code;

            if (code >= 200 && code < 300) {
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
                if (pendingAfter > 0) {
                    Serial.print(F("[CLOUD] Flushed queued reading (HTTP "));
                    Serial.print(code);
                    Serial.print(F(") | Remaining queue: "));
                    Serial.println(pendingAfter);
                }
            } else if (code == 400 || code == 422) {
                netTotalFailed = netTotalFailed + 1;
                if (xSemaphoreTake(netMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                    if (tqCount > 0) {
                        tqHead = (tqHead + 1) % OFFLINE_QUEUE_CAPACITY;
                        tqCount--;
                    }
                    xSemaphoreGive(netMutex);
                }
                Serial.print(F("[CLOUD] HTTP "));
                Serial.print(code);
                Serial.println(F(" rejected payload (check backend schema)."));
                break;
            } else {
                netBackendOk = false;
                netTotalFailed = netTotalFailed + 1;
                Serial.print(F("[CLOUD] Upload failed (code="));
                Serial.print(code);
                Serial.println(F("). Keeping reading in offline queue."));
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
        Serial.println(F("[DIAGNOSTIC IMU] IMU is OFFLINE. Probing..."));
        initializeMPU();
        delay(2000);
        return;
    }

    float ax, ay, az, gx, gy, gz, tempC;
    if (readImuSample(ax, ay, az, gx, gy, gz, tempC)) {
        float mag = sqrt(ax * ax + ay * ay + az * az);
        Serial.print(F("[IMU DIAG - ")); Serial.print(imuChipName);
        Serial.print(F("] Accel(m/s^2) X:")); Serial.print(ax, 2);
        Serial.print(F(" Y:")); Serial.print(ay, 2);
        Serial.print(F(" Z:")); Serial.print(az, 2);
        Serial.print(F(" | Mag:")); Serial.print(mag, 2);
        Serial.print(F(" | Gyro(rad/s) X:")); Serial.print(gx, 2);
        Serial.print(F(" Y:")); Serial.print(gy, 2);
        Serial.print(F(" Z:")); Serial.print(gz, 2);
        Serial.print(F(" | DieTemp:")); Serial.print(tempC, 1);
        Serial.println(F(" *C"));
    } else {
        Serial.println(F("[IMU DIAG] Sample read failed! Re-initializing..."));
        mpuOnline = false;
    }
    delay(200);
}

void runDiagnosticUltrasonic() {
    Serial.println(F("--- [DIAGNOSTIC JSN-SR04T ULTRASONIC TEST] ---"));

    unsigned long dur1 = 0;
    UltrasonicDiagStatus diag1 = US_ERR_TIMEOUT;
    Serial.print(F("Sensor 1 (TRIG:16, ECHO:17) Idle ECHO="));
    Serial.print(digitalRead(WATER1_ECHO) == HIGH ? F("HIGH") : F("LOW"));
    float d1 = readJsnSr04t(WATER1_TRIG, WATER1_ECHO, dur1, diag1);
    Serial.print(F(" | Pulse=")); Serial.print(dur1);
    Serial.print(F(" us | Status=")); Serial.print(getUltrasonicDiagText(diag1));
    Serial.print(F(" | Dist="));
    if (d1 > 0) { Serial.print(d1, 2); Serial.println(F(" cm")); }
    else { Serial.println(F("-1.0 cm")); }

    delay(150);

    unsigned long dur2 = 0;
    UltrasonicDiagStatus diag2 = US_ERR_TIMEOUT;
    Serial.print(F("Sensor 2 (TRIG:4,  ECHO:13) Idle ECHO="));
    Serial.print(digitalRead(WATER2_ECHO) == HIGH ? F("HIGH") : F("LOW"));
    float d2 = readJsnSr04t(WATER2_TRIG, WATER2_ECHO, dur2, diag2);
    Serial.print(F(" | Pulse=")); Serial.print(dur2);
    Serial.print(F(" us | Status=")); Serial.print(getUltrasonicDiagText(diag2));
    Serial.print(F(" | Dist="));
    if (d2 > 0) { Serial.print(d2, 2); Serial.println(F(" cm")); }
    else { Serial.println(F("-1.0 cm")); }

    Serial.println();
    delay(1000);
}

void runDiagnosticRFID() {
    if (!rfidOnline) {
        Serial.println(F("[DIAGNOSTIC RFID] Reader OFFLINE. Retrying SPI + PCD_Init..."));
        initializeRFID();
        delay(2000);
        return;
    }

    if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
        Serial.println(F(">>> [RFID DIAG] Card Detected! <<<"));
        Serial.print(F("Card UID: "));
        for (byte i = 0; i < rfid.uid.size; i++) {
            if (rfid.uid.uidByte[i] < 0x10) Serial.print("0");
            Serial.print(rfid.uid.uidByte[i], HEX);
            Serial.print(" ");
        }
        Serial.println();

        MFRC522::PICC_Type piccType = rfid.PICC_GetType(rfid.uid.sak);
        Serial.print(F("PICC Type: "));
        Serial.println(rfid.PICC_GetTypeName(piccType));
        Serial.println();

        rfid.PICC_HaltA();
        rfid.PCD_StopCrypto1();
    }
    delay(100);
}
