import React from 'react';
import {
  Flame,
  Waves,
  Activity,
  Cpu,
  Info,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  BellRing,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge, type BadgeVariant } from '../components/common/Badge';
import { StatCard, type CardSafetyStatus } from '../components/common/StatCard';
import { DeviceDiagnosticsPanel } from '../components/diagnostics/DeviceDiagnosticsPanel';
import { calculateWaterLevelPct, classifyWaterSensorState } from '../utils/waterLevel';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export const LiveMonitoringPage: React.FC = () => {
  const { gas, water, history, climate, backendState, hazard, hardware, dataMode } = useSewer();

  const w1Pct = calculateWaterLevelPct(water.water1Cm, water.water1Online);
  const w2Pct = calculateWaterLevelPct(water.water2Cm, water.water2Online);
  const w1Tier = classifyWaterSensorState(water.water1Cm, water.water1Online);
  const w2Tier = classifyWaterSensorState(water.water2Cm, water.water2Online);

  const mapWaterCardStatus = (tier: ReturnType<typeof classifyWaterSensorState>): CardSafetyStatus => {
    if (!hardware.deviceOnline || tier === 'OFFLINE') return 'offline';
    if (tier === 'CRITICAL') return 'critical';
    if (tier === 'DANGER') return 'danger';
    if (tier === 'CAUTION') return 'warning';
    return 'safe';
  };

  const sensorDiagnostics = [
    {
      id: 'MQ7-CO-01',
      name: 'Carbon Monoxide Sensor',
      model: 'MQ-7 (Raw ADC1 · Uncalibrated)',
      pin: 'ESP32 GPIO 34 (ADC1_CH6)',
      status: !hardware.deviceOnline
        ? 'OFFLINE'
        : (gas.coRaw ?? 0) >= 3400
        ? 'CRITICAL'
        : (gas.coRaw ?? 0) >= 3000
        ? 'DANGER'
        : (gas.coRaw ?? 0) >= 2000 || (gas.coRaw ?? 0) <= 10
        ? 'CAUTION'
        : 'SAFE',
      reading: gas.coRaw !== null ? `${gas.coRaw} ADC (${gas.coMv ?? '--'} mV)` : '--',
      sampleRate: '500 ms',
    },
    {
      id: 'MQ4-CH4-01',
      name: 'Methane Gas Sensor',
      model: 'MQ-4 (Raw ADC1 · Uncalibrated)',
      pin: 'ESP32 GPIO 35 (ADC1_CH7)',
      status: !hardware.deviceOnline
        ? 'OFFLINE'
        : (gas.methaneRaw ?? 0) >= 3400
        ? 'CRITICAL'
        : (gas.methaneRaw ?? 0) >= 3000
        ? 'DANGER'
        : (gas.methaneRaw ?? 0) >= 2000 || (gas.methaneRaw ?? 0) <= 10
        ? 'CAUTION'
        : 'SAFE',
      reading: gas.methaneRaw !== null ? `${gas.methaneRaw} ADC (${gas.methaneMv ?? '--'} mV)` : '--',
      sampleRate: '500 ms',
    },
    {
      id: 'JSN-SR04T-01',
      name: 'Waterproof Ultrasonic #1',
      model: 'JSN-SR04T (Top-Down)',
      pin: 'Trig: GPIO 16 | Echo: GPIO 17 (Divided)',
      status: !hardware.deviceOnline || w1Tier === 'OFFLINE' ? 'OFFLINE' : w1Tier,
      reading:
        hardware.deviceOnline && water.water1Online && water.water1Cm !== null
          ? `${water.water1Cm.toFixed(1)} cm (${w1Pct ?? '--'}%)`
          : 'SENSOR OFFLINE',
      sampleRate: '500 ms',
    },
    {
      id: 'JSN-SR04T-02',
      name: 'Waterproof Ultrasonic #2',
      model: 'JSN-SR04T (Top-Down)',
      pin: 'Trig: GPIO 25 | Echo: GPIO 26 (Divided)',
      status: !hardware.deviceOnline || w2Tier === 'OFFLINE' ? 'OFFLINE' : w2Tier,
      reading:
        hardware.deviceOnline && water.water2Online && water.water2Cm !== null
          ? `${water.water2Cm.toFixed(1)} cm (${w2Pct ?? '--'}%)`
          : 'SENSOR OFFLINE',
      sampleRate: '500 ms',
    },
    {
      id: 'MPU-IMU-01',
      name: '6-Axis IMU & Fall Sensor',
      model: hardware.imuChip || 'MPU6050 / MPU6500',
      pin: 'I2C SDA: GPIO 33 | SCL: GPIO 22',
      status: !hardware.deviceOnline || !hardware.mpuOnline
        ? 'OFFLINE'
        : hardware.fallDetected
        ? 'CRITICAL'
        : 'ONLINE',
      reading:
        hardware.deviceOnline && hardware.mpuOnline
          ? `|a|=${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s²`
          : 'SENSOR OFFLINE',
      sampleRate: '50 ms (20 Hz)',
    },
    {
      id: 'MFRC522-RFID',
      name: 'Worker Badge Reader',
      model: 'MFRC522 13.56MHz SPI',
      pin: 'SS:5 RST:21 SCK:18 MISO:19 MOSI:23',
      status: !hardware.deviceOnline || !hardware.rfidOnline ? 'OFFLINE' : 'ONLINE',
      reading: hardware.workerPresent ? `UID: ${hardware.workerUid}` : 'No Active Tag',
      sampleRate: 'Continuous Poll',
    },
    {
      id: 'ACTUATORS',
      name: 'Buzzer, LED & 12V Fan Relay',
      model: 'Active Buzzer + Status LED + 12V Fan',
      pin: 'Buz:32 Fan:27 LED:13/14/4',
      status: !hardware.deviceOnline
        ? 'OFFLINE'
        : hardware.buzzerOn
        ? 'DANGER'
        : hardware.fanOn
        ? 'CAUTION'
        : 'SAFE',
      reading: `Buz:${hardware.buzzerOn ? 'ON' : 'OFF'} Fan:${hardware.fanOn ? 'ON' : 'OFF'} LED:${hardware.ledState || '--'}`,
      sampleRate: 'Immediate',
    },
  ];

  const getBadgeVariant = (status: string): BadgeVariant => {
    if (status === 'CRITICAL') return 'critical';
    if (status === 'DANGER') return 'danger';
    if (status === 'CAUTION') return 'warning';
    if (status === 'OFFLINE') return 'offline';
    return 'safe';
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP TELEMETRY SUMMARY HEADER */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-mono uppercase tracking-widest text-deep-graphite/60">
              NODE ID: {hardware.deviceId} // FW {hardware.firmwareVersion || '2.5.0'}
            </span>
            <Badge variant={backendState.deviceOnline ? 'safe' : 'offline'} size="sm" dot>
              {backendState.deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
            </Badge>
            {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
              <Badge variant="warning" size="sm">
                SENSOR FAULT
              </Badge>
            )}
            <Badge
              variant={
                !backendState.deviceOnline && dataMode !== 'SIMULATOR'
                  ? 'offline'
                  : hazard.overall_status === 'DANGER'
                  ? 'danger'
                  : hazard.overall_status === 'CAUTION'
                  ? 'warning'
                  : 'safe'
              }
              size="sm"
            >
              STATUS: {!backendState.deviceOnline && dataMode !== 'SIMULATOR' ? 'OFFLINE' : hazard.overall_status}
            </Badge>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold editorial-header text-deep-graphite">
            Live Hardware Sensor &amp; Actuator Stream
          </h2>
          <p className="text-xs font-mono text-deep-graphite/60 mt-1">
            Displaying physical ESP32 sensor channels. Unavailable sensors (O₂, H₂S, DHT22) are never fabricated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-warm-ivory border border-bomb-beige text-xs font-mono">
            <span className="text-deep-graphite/60">Backend:</span>{' '}
            <span className={`font-bold ${backendState.connected ? 'text-safe-green' : 'text-slate-600'}`}>
              {backendState.connected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-warm-ivory border border-bomb-beige text-xs font-mono">
            <span className="text-deep-graphite/60">RSSI:</span>{' '}
            <span className={`font-bold ${backendState.deviceOnline ? 'text-safe-green' : 'text-slate-600'}`}>
              {backendState.deviceOnline && hardware.wifiRssi !== null ? `${hardware.wifiRssi} dBm` : 'OFFLINE'}
            </span>
          </div>
        </div>
      </div>

      {/* HAZARD SUMMARY BANNER */}
      <div
        className={`p-4 rounded-2xl border text-xs font-mono transition-all ${
          hazard.overall_status === 'DANGER'
            ? 'bg-emergency-red/10 border-emergency-red/40 text-emergency-red-dark'
            : hazard.overall_status === 'CAUTION'
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-900'
            : 'bg-safe-green/10 border-safe-green/30 text-safe-green'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {hazard.overall_status === 'DANGER' ? (
            <ShieldAlert className="w-5 h-5 text-emergency-red shrink-0 mt-0.5" />
          ) : hazard.overall_status === 'CAUTION' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-safe-green shrink-0 mt-0.5" />
          )}
          <div>
            <span className="font-bold uppercase tracking-wider">
              Overall Status: {hazard.overall_status} (
              {dataMode === 'SIMULATOR'
                ? 'SIMULATOR DATA'
                : backendState.deviceOnline
                ? 'LIVE HARDWARE DATA'
                : 'DEVICE OFFLINE'}
              )
            </span>
            <p className="text-[11px] opacity-85 mt-0.5">{hazard.summary_messages.join(' ')}</p>
          </div>
        </div>
        <div className="mt-2.5 pt-2 border-t border-current/15 flex items-center gap-1.5 text-[10px] opacity-80">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>{hazard.disclaimer}</span>
        </div>
      </div>

      {/* 2. SPACIOUS 3-COLUMN SENSOR CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
        <StatCard
          label="CO Gas Sensor (MQ-7)"
          value={dataMode === 'SIMULATOR' ? gas.co ?? '--' : gas.coRaw ?? '--'}
          unit={dataMode === 'SIMULATOR' ? 'PPM' : 'ADC'}
          secondaryMetric={dataMode === 'SIMULATOR' ? 'Simulated PPM' : `Pin Voltage: ${gas.coMv ?? '--'} mV`}
          calibrationStatus={dataMode === 'SIMULATOR' ? 'SIMULATED' : 'UNCALIBRATED'}
          sensorId="GPIO 34 · ADC1_CH6"
          dataSource={gas.dataSource}
          icon={Flame}
          status={
            !hardware.deviceOnline && dataMode !== 'SIMULATOR'
              ? 'offline'
              : hazard.co_status === 'DANGER'
              ? 'danger'
              : hazard.co_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={!hardware.deviceOnline && dataMode !== 'SIMULATOR' ? 'OFFLINE' : hazard.co_status}
          subValue="Caution >=2000 ADC · Danger >=3000 ADC · Critical >=3400 ADC"
        />

        <StatCard
          label="Methane Sensor (MQ-4)"
          value={dataMode === 'SIMULATOR' ? gas.methane ?? '--' : gas.methaneRaw ?? '--'}
          unit={dataMode === 'SIMULATOR' ? 'PPM' : 'ADC'}
          secondaryMetric={dataMode === 'SIMULATOR' ? 'Simulated PPM' : `Pin Voltage: ${gas.methaneMv ?? '--'} mV`}
          calibrationStatus={dataMode === 'SIMULATOR' ? 'SIMULATED' : 'UNCALIBRATED'}
          sensorId="GPIO 35 · ADC1_CH7"
          dataSource={gas.dataSource}
          icon={Activity}
          status={
            !hardware.deviceOnline && dataMode !== 'SIMULATOR'
              ? 'offline'
              : hazard.methane_status === 'DANGER'
              ? 'danger'
              : hazard.methane_status === 'CAUTION'
              ? 'warning'
              : 'safe'
          }
          badgeText={!hardware.deviceOnline && dataMode !== 'SIMULATOR' ? 'OFFLINE' : hazard.methane_status}
          subValue="Caution >=2000 ADC · Danger >=3000 ADC · Critical >=3400 ADC"
        />

        <StatCard
          label="Water Sensor #1 (JSN-SR04T)"
          value={
            hardware.deviceOnline && water.water1Online && water.water1Cm !== null
              ? water.water1Cm.toFixed(1)
              : 'OFFLINE'
          }
          unit={hardware.deviceOnline && water.water1Online && water.water1Cm !== null ? 'cm' : ''}
          secondaryMetric={
            hardware.deviceOnline && water.water1Online && w1Pct !== null
              ? `Water Level: ${w1Pct.toFixed(1)}%`
              : 'Water Level: SENSOR OFFLINE'
          }
          sensorId="TRIG 16 · ECHO 17"
          dataSource={hardware.deviceOnline && water.water1Online ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
          icon={Waves}
          status={mapWaterCardStatus(w1Tier)}
          badgeText={!hardware.deviceOnline || !water.water1Online ? 'SENSOR OFFLINE' : w1Tier}
          subValue="Empty Ref 200cm · Depth 180cm · 5-sample median filtered"
        />

        <StatCard
          label="Water Sensor #2 (JSN-SR04T)"
          value={
            hardware.deviceOnline && water.water2Online && water.water2Cm !== null
              ? water.water2Cm.toFixed(1)
              : 'OFFLINE'
          }
          unit={hardware.deviceOnline && water.water2Online && water.water2Cm !== null ? 'cm' : ''}
          secondaryMetric={
            hardware.deviceOnline && water.water2Online && w2Pct !== null
              ? `Water Level: ${w2Pct.toFixed(1)}%`
              : 'Water Level: SENSOR OFFLINE'
          }
          sensorId="TRIG 25 · ECHO 26"
          dataSource={hardware.deviceOnline && water.water2Online ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
          icon={Waves}
          status={mapWaterCardStatus(w2Tier)}
          badgeText={!hardware.deviceOnline || !water.water2Online ? 'SENSOR OFFLINE' : w2Tier}
          subValue="Empty Ref 200cm · Depth 180cm · Independent sensor #2"
        />

        <StatCard
          label="Safety Actuators"
          value={!hardware.deviceOnline ? 'OFFLINE' : hardware.buzzerOn ? 'ALARM ON' : 'STANDBY'}
          unit=""
          secondaryMetric={`Fan Relay: ${hardware.fanOn ? 'ON' : 'OFF'} · LED: ${hardware.ledState || '--'}`}
          sensorId="BUZ 32 · RELAY 27 · LED 13/14/4"
          dataSource={gas.dataSource}
          icon={BellRing}
          status={
            !hardware.deviceOnline
              ? 'offline'
              : hardware.buzzerOn
              ? 'critical'
              : hardware.fanOn
              ? 'warning'
              : 'safe'
          }
          badgeText={!hardware.deviceOnline ? 'OFFLINE' : hardware.ledState || 'READY'}
          subValue={`IMU Die Temp: ${hardware.mpuOnline && climate.imuTempC !== null ? `${climate.imuTempC.toFixed(1)}°C` : 'OFFLINE'}`}
        />

        <StatCard
          label="MPU6050 Movement & Fall"
          value={!hardware.deviceOnline || !hardware.mpuOnline ? 'OFFLINE' : hardware.fallDetected ? 'FALL' : 'ONLINE'}
          unit=""
          secondaryMetric={
            hardware.deviceOnline && hardware.mpuOnline
              ? `|a| = ${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s²`
              : 'No I2C IMU detected'
          }
          sensorId="I2C SDA 33 · SCL 22"
          dataSource={hardware.deviceOnline && hardware.mpuOnline ? 'HARDWARE_LIVE' : 'HARDWARE_OFFLINE'}
          icon={Cpu}
          status={
            !hardware.deviceOnline || !hardware.mpuOnline
              ? 'offline'
              : hardware.fallDetected
              ? 'critical'
              : 'safe'
          }
          badgeText={!hardware.deviceOnline || !hardware.mpuOnline ? 'SENSOR OFFLINE' : hardware.fallDetected ? 'CRITICAL' : 'ONLINE'}
          subValue={hardware.imuChip || 'MPU6050 / MPU6500'}
        />
      </div>

      {/* 3. LIVE CHART */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite flex items-center gap-2">
              <Activity className="w-4 h-4 text-cobalt" />
              <span>Multi-Channel Telemetry Waveform</span>
            </h3>
            <p className="text-xs font-mono text-deep-graphite/60">
              {dataMode === 'SIMULATOR' ? 'Simulated gas & sonar stream' : 'Real ESP32 hardware telemetry stream'}
            </p>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E8D5B5" opacity={0.6} />
              <XAxis dataKey="time" stroke="#252A35" opacity={0.5} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
              <YAxis stroke="#252A35" opacity={0.5} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#252A35',
                  color: '#F5F0E6',
                  borderRadius: '8px',
                  border: '1px solid #E8D5B5',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                }}
              />
              <Line
                type="monotone"
                dataKey={dataMode === 'SIMULATOR' ? 'co' : 'coRaw'}
                name={dataMode === 'SIMULATOR' ? 'CO (ppm)' : 'CO Raw ADC'}
                stroke="#2346C7"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey={dataMode === 'SIMULATOR' ? 'methane' : 'methaneRaw'}
                name={dataMode === 'SIMULATOR' ? 'Methane (ppm)' : 'Methane Raw ADC'}
                stroke="#D64545"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. DIAGNOSTICS PANEL */}
      <DeviceDiagnosticsPanel />

      {/* 5. SENSOR HARDWARE DIAGNOSTICS TABLE */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Connected ESP32 Hardware Channel Registry
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/55">
            No O₂ / H₂S / DHT22 sensors fitted
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-bomb-beige/60 text-deep-graphite/60 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3">Hardware Module</th>
                <th className="py-2.5 px-3">ESP32 Pin Mapping</th>
                <th className="py-2.5 px-3">Rate</th>
                <th className="py-2.5 px-3">Live Reading</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bomb-beige/40">
              {sensorDiagnostics.map((item) => (
                <tr key={item.id} className="hover:bg-warm-ivory/50 transition-colors">
                  <td className="py-3 px-3 font-bold text-deep-graphite whitespace-nowrap">{item.id}</td>
                  <td className="py-3 px-3 text-deep-graphite/80">{item.model}</td>
                  <td className="py-3 px-3 text-deep-graphite/60">{item.pin}</td>
                  <td className="py-3 px-3 text-deep-graphite/70 whitespace-nowrap">{item.sampleRate}</td>
                  <td className="py-3 px-3 font-semibold text-deep-graphite whitespace-nowrap">{item.reading}</td>
                  <td className="py-3 px-3">
                    <Badge variant={getBadgeVariant(item.status)} size="sm">
                      {item.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
