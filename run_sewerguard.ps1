param(
    [switch]$Upload,
    [switch]$MonitorOnly,
    [switch]$CheckOnly,
    [switch]$NoBrowser,
    [string]$Port = ""
)

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$FirmwareDir = Join-Path $ProjectRoot "firmware"
$WifiConfigPath = Join-Path $FirmwareDir "include\wifi_secrets.h"
if (-not (Test-Path $WifiConfigPath)) {
    $WifiConfigPath = Join-Path $FirmwareDir "include\wifi_config.h"
}
$BackendUrl = "https://sewerguard-6t1t.onrender.com"
$WebsiteUrl = "https://frontend-mu-brown-avyjlqp4ee.vercel.app"

function Find-PioExe {
    $cmd = Get-Command pio -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $defaultPio = Join-Path $env:USERPROFILE ".platformio\penv\Scripts\pio.exe"
    if (Test-Path $defaultPio) { return $defaultPio }
    return $null
}

function Find-Esp32Port {
    param([string]$RequestedPort)
    if ($RequestedPort) { return $RequestedPort }

    $ports = Get-PnpDevice -Class Ports -Status OK -ErrorAction SilentlyContinue
    if ($ports) {
        $usbPorts = $ports | Where-Object {
            $_.FriendlyName -match "(CP210|CH340|CH910|FTDI|Silicon Labs|USB Serial|USB-SERIAL)" -and
            $_.FriendlyName -notmatch "Bluetooth"
        }
        foreach ($p in $usbPorts) {
            if ($p.FriendlyName -match "\((COM\d+)\)") {
                return $Matches[1]
            }
        }
    }
    return $null
}

function Check-BackendAndWifiConfig {
    Write-Host ""
    Write-Host "=== 1. CHECKING WI-FI CONFIG & DEPLOYED BACKEND ===" -ForegroundColor Cyan

    if (Test-Path $WifiConfigPath) {
        $cfg = Get-Content $WifiConfigPath -Raw
        if ($cfg -match '#define\s+WIFI_SSID\s+"([^"]*)"') {
            $ssid = $Matches[1]
            if ($ssid -eq "YOUR_WIFI_SSID" -or [string]::IsNullOrWhiteSpace($ssid)) {
                Write-Host "[WARN] WIFI_SSID in $WifiConfigPath is still '$ssid'." -ForegroundColor Yellow
                Write-Host "       Either edit firmware\include\wifi_secrets.h before uploading, OR send 'wifi:SSID,PASSWORD' in Serial Monitor." -ForegroundColor Yellow
            } else {
                Write-Host "[OK]   Configured Wi-Fi SSID: $ssid" -ForegroundColor Green
            }
        }
    }

    try {
        $resp = Invoke-RestMethod -Uri "$BackendUrl/api/system/status" -TimeoutSec 20
        Write-Host "[OK]   Deployed Backend ONLINE: $BackendUrl" -ForegroundColor Green
        if ($null -ne $resp.device_status) {
            Write-Host "       ESP32 Cloud Status   : $($resp.device_status)" -ForegroundColor $(if ($resp.device_online) { "Green" } else { "Yellow" })
            if ($resp.device_last_seen_at) {
                Write-Host "       Last Hardware Seen   : $($resp.device_last_seen_at)" -ForegroundColor Gray
            }
            if ($resp.hardware_device) {
                Write-Host "       Last Safety Status   : $($resp.hardware_device.safety_status) | RSSI: $($resp.hardware_device.wifi_rssi) dBm" -ForegroundColor Gray
            }
        } else {
            Write-Host "[WARN] Deployed backend is still on the older API schema (device_status not present yet)." -ForegroundColor Yellow
            Write-Host "       Push/deploy the updated backend code to Render so hardware endpoints are active." -ForegroundColor Yellow
        }
    } catch {
        Write-Host "[WARN] Could not reach deployed backend ($BackendUrl): $($_.Exception.Message)" -ForegroundColor Red
        Write-Host "       Note: Render free-tier backends can take 15-30s on cold start." -ForegroundColor Yellow
    }
}

Write-Host "======================================================" -ForegroundColor Blue
Write-Host "   SEWERGUARD - REAL HARDWARE RUNNER & MONITOR" -ForegroundColor Blue
Write-Host "======================================================" -ForegroundColor Blue

$PioExe = Find-PioExe
if (-not $PioExe) {
    Write-Host "[ERROR] PlatformIO (pio.exe) not found. Install PlatformIO or VS Code PlatformIO IDE." -ForegroundColor Red
    exit 1
}
Write-Host "[OK] PlatformIO found: $PioExe" -ForegroundColor Green

$DetectedPort = Find-Esp32Port -RequestedPort $Port
if ($DetectedPort) {
    Write-Host "[OK] ESP32 USB-UART detected on port: $DetectedPort" -ForegroundColor Green
} else {
    Write-Host "[WARN] No ESP32 USB-UART COM port detected. Connect ESP32 via USB cable." -ForegroundColor Yellow
}

Check-BackendAndWifiConfig

if ($CheckOnly) {
    exit 0
}

# Interactive mode if neither -Upload nor -MonitorOnly was explicitly passed
if (-not $Upload -and -not $MonitorOnly) {
    Write-Host ""
    Write-Host "Select Action:" -ForegroundColor Cyan
    Write-Host "  [1] Build firmware + Open Website + Start Serial Monitor (No flash)"
    Write-Host "  [2] Build + UPLOAD firmware to ESP32 + Open Website + Start Serial Monitor"
    Write-Host "  [3] Start Serial Monitor only + Open Website"
    Write-Host "  [4] Build firmware only"
    $choice = Read-Host "Enter choice (1-4, default 1)"
    if ($choice -eq "2") { $Upload = $true }
    elseif ($choice -eq "3") { $MonitorOnly = $true }
    elseif ($choice -eq "4") {
        & $PioExe run -d $FirmwareDir
        exit $LASTEXITCODE
    }
}

if (-not $MonitorOnly) {
    Write-Host ""
    Write-Host "=== 2. BUILDING ESP32 FIRMWARE ===" -ForegroundColor Cyan
    & $PioExe run -d $FirmwareDir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Firmware build failed. Fix compile errors before uploading." -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "[OK] Firmware built cleanly." -ForegroundColor Green
}

if ($Upload) {
    if (-not $DetectedPort) {
        Write-Host "[ERROR] Cannot upload: No ESP32 COM port detected." -ForegroundColor Red
        exit 1
    }
    Write-Host ""
    Write-Host "=== 3. UPLOADING FIRMWARE TO ESP32 ($DetectedPort) ===" -ForegroundColor Cyan
    & $PioExe run -d $FirmwareDir -t upload --upload-port $DetectedPort
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Firmware upload failed. Check USB cable, COM port, or hold BOOT button during upload." -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "[OK] Firmware uploaded successfully." -ForegroundColor Green
}

if (-not $NoBrowser) {
    Write-Host ""
    Write-Host "=== 4. OPENING SEWERGUARD WEBSITE ===" -ForegroundColor Cyan
    Write-Host "Opening $WebsiteUrl in your browser..." -ForegroundColor Gray
    Start-Process $WebsiteUrl
}

if (-not $DetectedPort) {
    Write-Host "[WARN] Skipping Serial Monitor because no ESP32 COM port was found." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "=== 5. STARTING SERIAL MONITOR ($DetectedPort @ 115200) ===" -ForegroundColor Cyan
Write-Host "Watch for [WIFI] Connected! and [CLOUD] / HTTP=201 lines." -ForegroundColor Gray
Write-Host "Tip: Commands: '1'=FAN ON TEST, '0'=AUTO MODE, 'b'=BUZZER ON, 'n'=BUZZER OFF, 'status', 'r'=reset, Ctrl+C=exit." -ForegroundColor Gray
& $PioExe device monitor -d $FirmwareDir -p $DetectedPort -b 115200
