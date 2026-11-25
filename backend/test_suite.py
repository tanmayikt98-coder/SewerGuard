import urllib.request
import json
import sqlite3
import sys
import time

BASE_URL = "http://127.0.0.1:8001"
DB_PATH = "C:\\Users\\HP\\Desktop\\SewerGuard\\backend\\sewerguard.db"

results = {"passed": 0, "failed": 0, "tests": []}

def record_test(name, success, details=""):
    status = "PASS" if success else "FAIL"
    results["tests"].append({"name": name, "status": status, "details": details})
    if success:
        results["passed"] += 1
        print(f"[PASS] {name}: {details}")
    else:
        results["failed"] += 1
        print(f"[FAIL] {name}: {details}", file=sys.stderr)

def http_get(endpoint):
    req = urllib.request.Request(f"{BASE_URL}{endpoint}")
    with urllib.request.urlopen(req, timeout=5) as res:
        return json.loads(res.read().decode())

def http_post(endpoint, payload=None):
    data = json.dumps(payload).encode() if payload is not None else b"{}"
    req = urllib.request.Request(
        f"{BASE_URL}{endpoint}",
        data=data,
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=5) as res:
        return json.loads(res.read().decode())

print("==================================================")
print("SEWERGUARD SYSTEM VERIFICATION & TEST SUITE")
print("==================================================")

# TEST 1: Database preservation
try:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT id, gas_level, temperature, humidity, water_level, recorded_at, h2s_level, co_level, methane_level, oxygen_level FROM sensor_readings WHERE id=1;")
    row1 = cursor.fetchone()
    conn.close()
    if row1 and row1[0] == 1 and row1[1] == 12.5:
        record_test("Database Preservation (Record #1 intact)", True, f"Found Row #1 with original gas_level={row1[1]}, temp={row1[2]}")
    else:
        record_test("Database Preservation (Record #1 intact)", False, f"Unexpected Row #1 data: {row1}")
except Exception as e:
    record_test("Database Preservation", False, str(e))

# TEST 2: Backend Startup & System Status
try:
    status = http_get("/api/system/status")
    has_keys = all(k in status for k in ["status", "latest_sensor_reading", "fan", "active_alerts", "registered_workers"])
    record_test("Backend Startup & /api/system/status", has_keys, f"Status: {status.get('status')}, Active Alerts: {status.get('active_alerts')}")
except Exception as e:
    record_test("Backend Startup & /api/system/status", False, str(e))

# TEST 3: Legacy Sensor Creation (Backward compatibility)
try:
    legacy_payload = {
        "gas_level": 18.5,
        "temperature": 26.2,
        "humidity": 65.0,
        "water_level": 20.0
    }
    legacy_res = http_post("/api/sensors", legacy_payload)
    compat_ok = (
        legacy_res.get("gas_level") == 18.5 and
        legacy_res.get("co_level") == 18.5
    )
    record_test("Legacy Sensor Creation & Backward Compat", compat_ok, f"Returned ID={legacy_res.get('id')}, gas_level={legacy_res.get('gas_level')}, co_level={legacy_res.get('co_level')}")
except Exception as e:
    record_test("Legacy Sensor Creation", False, str(e))

# TEST 4: Extended Sensor Creation (New fields)
try:
    ext_payload = {
        "h2s_level": 2.5,
        "co_level": 14.0,
        "methane_level": 600.0,
        "oxygen_level": 20.9,
        "temperature": 27.1,
        "humidity": 62.0,
        "water_level": 15.0
    }
    ext_res = http_post("/api/sensors", ext_payload)
    ext_ok = (
        ext_res.get("h2s_level") == 2.5 and
        ext_res.get("co_level") == 14.0 and
        ext_res.get("methane_level") == 600.0 and
        ext_res.get("oxygen_level") == 20.9 and
        ext_res.get("gas_level") == 14.0
    )
    record_test("Extended Sensor Creation (H2S, CO, Methane, O2)", ext_ok, f"Returned ID={ext_res.get('id')}, H2S={ext_res.get('h2s_level')} ppm, O2={ext_res.get('oxygen_level')}%")
except Exception as e:
    record_test("Extended Sensor Creation", False, str(e))

# TEST 5: Sensor History API
try:
    history = http_get("/api/sensors/history?limit=5")
    hist_ok = isinstance(history, list) and len(history) > 0
    record_test("GET /api/sensors/history", hist_ok, f"Fetched {len(history)} recent readings")
except Exception as e:
    record_test("GET /api/sensors/history", False, str(e))

# TEST 6: Simulator Status & Toggle
try:
    sim_toggle = http_post("/api/simulator/toggle", {"running": True, "scenario": "normal"})
    toggle_ok = sim_toggle.get("is_running") is True
    record_test("Simulator Status & Toggle (/api/simulator/toggle)", toggle_ok, f"is_running: {sim_toggle.get('is_running')}")
except Exception as e:
    record_test("Simulator Status & Toggle", False, str(e))

# TEST 7: Simulator Normal Condition Demonstration
try:
    demo_normal = http_post("/api/simulator/generate", {"scenario": "normal", "auto_trigger_fan": True, "auto_log_alert": True})
    sim_state = http_get("/api/simulator/status")
    hazard = sim_state.get("hazard", {})
    normal_ok = (
        hazard.get("overall_status") == "SAFE" and
        demo_normal.get("co_level") < 35.0 and
        demo_normal.get("h2s_level") < 5.0
    )
    record_test("Simulator Normal Demonstration Reading", normal_ok, f"Hazard: {hazard.get('overall_status')}, CO: {demo_normal.get('co_level')} ppm, H2S: {demo_normal.get('h2s_level')} ppm")
except Exception as e:
    record_test("Simulator Normal Demonstration", False, str(e))

# Count alerts before warning
conn = sqlite3.connect(DB_PATH)
c = conn.cursor()
c.execute("SELECT COUNT(*) FROM alerts;")
alerts_before_warning = c.fetchone()[0]
conn.close()

# TEST 8: Simulator Warning Condition Demonstration
try:
    demo_warning = http_post("/api/simulator/generate", {"scenario": "warning", "auto_trigger_fan": True, "auto_log_alert": True})
    sim_state = http_get("/api/simulator/status")
    hazard = sim_state.get("hazard", {})
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT COUNT(*) FROM alerts;")
    alerts_after_warning = c.fetchone()[0]
    conn.close()
    
    warning_ok = (
        hazard.get("overall_status") == "CAUTION" and
        alerts_after_warning == alerts_before_warning + 1
    )
    record_test("Simulator Warning Demonstration & Hazard Detection", warning_ok, f"Hazard: {hazard.get('overall_status')}, CO: {demo_warning.get('co_level')} ppm, Alert added: {alerts_after_warning > alerts_before_warning}")
except Exception as e:
    record_test("Simulator Warning Demonstration", False, str(e))

# TEST 9: Alert Deduplication on Repeated Warning Demonstration
try:
    # Triggering another warning reading while in CAUTION state should NOT create a duplicate alert
    demo_warning_dup = http_post("/api/simulator/generate", {"scenario": "warning", "auto_trigger_fan": True, "auto_log_alert": True})
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT COUNT(*) FROM alerts;")
    alerts_after_dup = c.fetchone()[0]
    conn.close()
    
    dedup_ok = alerts_after_dup == alerts_after_warning
    record_test("Alert Deduplication (No duplicate alert on consecutive CAUTION)", dedup_ok, f"Alert count before: {alerts_after_warning}, after: {alerts_after_dup}")
except Exception as e:
    record_test("Alert Deduplication", False, str(e))

# TEST 10: Simulator Emergency Condition & Fan Automation
try:
    demo_emerg = http_post("/api/simulator/generate", {"scenario": "emergency", "auto_trigger_fan": True, "auto_log_alert": True})
    sim_state = http_get("/api/simulator/status")
    hazard = sim_state.get("hazard", {})
    fan_state = http_get("/api/system/status").get("fan", {})
    
    emerg_ok = (
        hazard.get("overall_status") == "DANGER" and
        fan_state.get("is_on") is True
    )
    record_test("Simulator Emergency Demonstration & Fan Automation", emerg_ok, f"Hazard: {hazard.get('overall_status')}, Fan is_on: {fan_state.get('is_on')}, CO: {demo_emerg.get('co_level')} ppm")
except Exception as e:
    record_test("Simulator Emergency Demonstration", False, str(e))

# TEST 11: Fan Device Control API
try:
    fan_off = http_post("/api/devices/fan", {"is_on": False})
    fan_on = http_post("/api/devices/fan", {"is_on": True})
    fan_ok = fan_off.get("is_on") is False and fan_on.get("is_on") is True
    record_test("Device Fan Control API (/api/devices/fan)", fan_ok, f"Fan cycled: False -> True verified")
except Exception as e:
    record_test("Device Fan Control API", False, str(e))

# TEST 12: Worker Registration API
test_uid = f"TEST-RFID-{int(time.time()*1000)}"
try:
    worker_reg = http_post("/api/workers", {"name": "Test Inspector", "rfid_uid": test_uid})
    reg_ok = worker_reg.get("rfid_uid") == test_uid and worker_reg.get("active") is True
    record_test("Worker Registration API (/api/workers)", reg_ok, f"Registered: {worker_reg.get('name')} ({worker_reg.get('rfid_uid')})")
except Exception as e:
    record_test("Worker Registration API", False, str(e))

# TEST 13: RFID Scan API (Authorized & Unauthorized)
try:
    scan_auth = http_post("/api/workers/scan", {"rfid_uid": test_uid})
    scan_unauth = http_post("/api/workers/scan", {"rfid_uid": "INVALID-RFID-99999"})
    scan_ok = (
        scan_auth.get("result") == "authorized" and
        scan_unauth.get("result") == "unknown"
    )
    record_test("Worker RFID Scanning (/api/workers/scan)", scan_ok, f"Auth scan: {scan_auth.get('result')}, Denied scan: {scan_unauth.get('result')}")
except Exception as e:
    record_test("Worker RFID Scanning", False, str(e))

# Reset simulator back to normal idle
try:
    http_post("/api/simulator/toggle", {"running": False, "scenario": "normal"})
    http_post("/api/simulator/generate", {"scenario": "normal", "auto_trigger_fan": False, "auto_log_alert": False})
    http_post("/api/devices/fan", {"is_on": False})
except Exception:
    pass

print("==================================================")
print(f"TEST SUMMARY: {results['passed']} PASSED, {results['failed']} FAILED")
print("==================================================")

if results["failed"] > 0:
    sys.exit(1)
