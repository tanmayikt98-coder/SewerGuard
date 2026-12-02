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
import { Badge } from '../components/common/Badge';
import { DeviceDiagnosticsPanel } from '../components/diagnostics/DeviceDiagnosticsPanel';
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

  const sensorDiagnostics = [
    {
      id: 'MQ7-CO-01',
      name: 'Carbon Monoxide Sensor',
      model: 'MQ-7 (Raw ADC1)',
      pin: 'ESP32 GPIO 34 (ADC1_CH6)',
      status: !hardware.deviceOnline ? 'OFFLINE' : (gas.coRaw ?? 0) >= 3000 ? 'CRITICAL' : (gas.coRaw ?? 0) >= 2000 || (gas.coRaw ?? 0) <= 10 ? 'WARNING' : 'OPTIMAL',
      reading: gas.coRaw !== null ? `${gas.coRaw} ADC (${gas.coMv ?? '--'} mV)` : '--',
      sampleRate: '2000 ms',
    },
    {
      id: 'MQ4-CH4-01',
      name: 'Methane Gas Sensor',
      model: 'MQ-4 (Raw ADC1)',
      pin: 'ESP32 GPIO 35 (ADC1_CH7)',
      status: !hardware.deviceOnline ? 'OFFLINE' : (gas.methaneRaw ?? 0) >= 3000 ? 'CRITICAL' : (gas.methaneRaw ?? 0) >= 2000 || (gas.methaneRaw ?? 0) <= 10 ? 'WARNING' : 'OPTIMAL',
      reading: gas.methaneRaw !== null ? `${gas.methaneRaw} ADC (${gas.methaneMv ?? '--'} mV)` : '--',
      sampleRate: '2000 ms',
    },
    {
      id: 'JSN-SR04T-01',
      name: 'Waterproof Ultrasonic #1',
      model: 'JSN-SR04T (Top-Down)',
      pin: 'Trig: GPIO 16 | Echo: GPIO 17 (Divided)',
      status: !hardware.deviceOnline || !water.water1Online ? 'OFFLINE' : (water.water1Cm ?? 999) < 23 ? 'CRITICAL' : (water.water1Cm ?? 999) < 35 ? 'WARNING' : 'OPTIMAL',
      reading: water.water1Online && water.water1Cm !== null ? `${water.water1Cm.toFixed(1)} cm` : 'OFFLINE',
      sampleRate: '2000 ms',
    },
    {
      id: 'JSN-SR04T-02',
      name: 'Waterproof Ultrasonic #2',
      model: 'JSN-SR04T (Top-Down)',
      pin: 'Trig: GPIO 25 | Echo: GPIO 26 (Divided)',
      status: !hardware.deviceOnline || !water.water2Online ? 'OFFLINE' : (water.water2Cm ?? 999) < 23 ? 'CRITICAL' : (water.water2Cm ?? 999) < 35 ? 'WARNING' : 'OPTIMAL',
      reading: water.water2Online && water.water2Cm !== null ? `${water.water2Cm.toFixed(1)} cm` : 'OFFLINE',
      sampleRate: '500 ms',
    },
    {
      id: 'MPU-IMU-01',
      name: '6-Axis IMU & Fall Sensor',
      model: hardware.imuChip || 'MPU6050 / MPU6500',
      pin: 'I2C SDA: GPIO 33 | SCL: GPIO 22',
      status: !hardware.deviceOnline || !hardware.mpuOnline ? 'OFFLINE' : hardware.fallDetected ? 'CRITICAL' : 'OPTIMAL',
      reading: hardware.mpuOnline ? `|a|=${hardware.accelMagnitude?.toFixed(2) ?? '--'} m/s²` : 'OFFLINE',
      sampleRate: '50 ms (20 Hz)',
    },
    {
      id: 'MFRC522-RFID',
      name: 'Worker Badge Reader',
      model: 'MFRC522 13.56MHz SPI',
      pin: 'SS:5 RST:21 SCK:18 MISO:19 MOSI:23',
      status: !hardware.deviceOnline || !hardware.rfidOnline ? 'OFFLINE' : 'OPTIMAL',
      reading: hardware.workerPresent ? `UID: ${hardware.workerUid}` : 'No Tag',
      sampleRate: 'Continuous Poll',
    },
    {
      id: 'ACTUATORS',
      name: 'Buzzer, RGB LED & Fan Relay',
      model: 'Active Buzzer + Common-Anode RGB + 12V Fan',
      pin: 'Buz:32 Fan:27 RGB:13/14/4',
      status: hardware.buzzerOn ? 'CRITICAL' : hardware.fanOn ? 'WARNING' : 'OPTIMAL',
      reading: `Buz:${hardware.buzzerOn ? 'ON' : 'OFF'} Fan:${hardware.fanOn ? 'ON' : 'OFF'} LED:${hardware.ledState || '--'}`,
      sampleRate: 'Immediate',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. TOP TELEMETRY SUMMARY HEADER */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-mono uppercase tracking-widest text-deep-graphite/60">
              NODE ID: {hardware.deviceId} // FW {hardware.firmwareVersion || '2.4.0'}
            </span>
            <Badge variant={backendState.deviceOnline ? 'safe' : 'danger'} size="sm">
              {backendState.deviceOnline ? 'DEVICE ONLINE' : 'DEVICE OFFLINE'}
            </Badge>
            {dataMode === 'HARDWARE_LIVE' && hardware.sensorFault && (
              <Badge variant="warning" size="sm">
                SENSOR ERROR
              </Badge>
            )}
            <Badge
              variant={hazard.overall_status === 'DANGER' ? 'danger' : hazard.overall_status === 'CAUTION' ? 'warning' : 'safe'}
              size="sm"
            >
              STATUS: {hazard.overall_status}
            </Badge>
          </div>
          <h2 className="text-2xl font-bold editorial-header text-deep-graphite">
            Live Hardware Sensor & Actuator Stream
          </h2>
          <p className="text-xs font-mono text-deep-graphite/60 mt-1">
            Displaying actual physical ESP32 sensor channels. Unavailable sensors (O₂, H₂S, DHT22) are never fabricated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-warm-ivory border border-bomb-beige text-xs font-mono">
            <span className="text-deep-graphite/60">Backend Link:</span>{' '}
            <span className={`font-bold ${backendState.connected ? 'text-safe-green' : 'text-emergency-red'}`}>
              {backendState.connected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div className="px-4 py-2 rounded-xl bg-warm-ivory border border-bomb-beige text-xs font-mono">
            <span className="text-deep-graphite/60">ESP32 RSSI:</span>{' '}
            <span className={`font-bold ${backendState.deviceOnline ? 'text-safe-green' : 'text-deep-graphite/50'}`}>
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
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {hazard.overall_status === 'DANGER' ? (
              <ShieldAlert className="w-5 h-5 text-emergency-red shrink-0" />
            ) : hazard.overall_status === 'CAUTION' ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-safe-green shrink-0" />
            )}
            <div>
              <span className="font-bold uppercase tracking-wider">
                Overall Status: {hazard.overall_status} ({dataMode === 'SIMULATOR' ? 'SIMULATOR DATA' : backendState.deviceOnline ? 'LIVE HARDWARE DATA' : 'DEVICE OFFLINE'})
              </span>
              <p className="text-[11px] opacity-80 mt-0.5">{hazard.summary_messages.join(' ')}</p>
            </div>
          </div>
        </div>
        <div className="mt-2.5 pt-2 border-t border-current/15 flex items-center gap-1.5 text-[10px] opacity-75">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>{hazard.disclaimer}</span>
        </div>
      </div>

      {/* 1B. BROWSER-ACCESSIBLE ESP32 CLOUD & WI-FI DIAGNOSTICS */}
      <DeviceDiagnosticsPanel />

      {/* 2. PRIMARY HARDWARE CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* CO MQ-7 */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-red-100 text-emergency-red">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase text-deep-graphite">CO (MQ-7)</h4>
                <p className="text-[10px] font-mono text-deep-graphite/50">GPIO 34 Raw ADC</p>
              </div>
            </div>
            <Badge variant={hazard.co_status === 'DANGER' ? 'danger' : hazard.co_status === 'CAUTION' ? 'warning' : 'safe'} size="sm">
              {hazard.co_status}
            </Badge>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-4xl font-extrabold font-mono text-deep-graphite">
              {dataMode === 'SIMULATOR' ? (gas.co ?? '--') : (gas.coRaw ?? '--')}
            </span>
            <span className="text-xs font-mono text-deep-graphite/60 font-semibold">
              {dataMode === 'SIMULATOR' ? 'PPM' : 'RAW ADC'}
            </span>
          </div>
          <div className="text-[10px] font-mono text-deep-graphite/60">
            {dataMode === 'SIMULATOR' ? 'Simulated PPM' : `Pin Voltage: ${gas.coMv ?? '--'} mV | Warn 2000 | Danger 3000`}
          </div>
        </div>

        {/* Methane MQ-4 */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase text-deep-graphite">Methane (MQ-4)</h4>
                <p className="text-[10px] font-mono text-deep-graphite/50">GPIO 35 Raw ADC</p>
              </div>
            </div>
            <Badge variant={hazard.methane_status === 'DANGER' ? 'danger' : hazard.methane_status === 'CAUTION' ? 'warning' : 'safe'} size="sm">
              {hazard.methane_status}
            </Badge>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-4xl font-extrabold font-mono text-deep-graphite">
              {dataMode === 'SIMULATOR' ? (gas.methane ?? '--') : (gas.methaneRaw ?? '--')}
            </span>
            <span className="text-xs font-mono text-deep-graphite/60 font-semibold">
              {dataMode === 'SIMULATOR' ? 'PPM' : 'RAW ADC'}
            </span>
          </div>
          <div className="text-[10px] font-mono text-deep-graphite/60">
            {dataMode === 'SIMULATOR' ? 'Simulated PPM' : `Pin Voltage: ${gas.methaneMv ?? '--'} mV | Warn 2000 | Danger 3000`}
          </div>
        </div>

        {/* Water Sensor 1 */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-cyan-100 text-cyan-700">
                <Waves className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase text-deep-graphite">Water #1</h4>
                <p className="text-[10px] font-mono text-deep-graphite/50">JSN-SR04T (16/17)</p>
              </div>
            </div>
            <Badge variant={water.water1Online ? 'safe' : 'warning'} size="sm">
              {water.water1Online ? 'ONLINE' : 'OFFLINE'}
            </Badge>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-4xl font-extrabold font-mono text-deep-graphite">
              {water.water1Online && water.water1Cm !== null ? water.water1Cm.toFixed(1) : '--'}
            </span>
            <span className="text-xs font-mono text-deep-graphite/60 font-semibold">CM CLEAR</span>
          </div>
          <div className="text-[10px] font-mono text-deep-graphite/60">
            Warn &lt;35 cm | Danger &lt;23 cm
          </div>
        </div>

        {/* Water Sensor 2 */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-100 text-cobalt">
                <Waves className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase text-deep-graphite">Water #2</h4>
                <p className="text-[10px] font-mono text-deep-graphite/50">JSN-SR04T (25/26)</p>
              </div>
            </div>
            <Badge variant={water.water2Online ? 'safe' : 'warning'} size="sm">
              {water.water2Online ? 'ONLINE' : 'OFFLINE'}
            </Badge>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-4xl font-extrabold font-mono text-deep-graphite">
              {water.water2Online && water.water2Cm !== null ? water.water2Cm.toFixed(1) : '--'}
            </span>
            <span className="text-xs font-mono text-deep-graphite/60 font-semibold">CM CLEAR</span>
          </div>
          <div className="text-[10px] font-mono text-deep-graphite/60">
            Warn &lt;35 cm | Danger &lt;23 cm
          </div>
        </div>

        {/* Actuators */}
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold font-mono uppercase text-deep-graphite">Local Outputs</h4>
                <p className="text-[10px] font-mono text-deep-graphite/50">ESP32 Safety</p>
              </div>
            </div>
            <Badge variant={hardware.buzzerOn ? 'danger' : 'safe'} size="sm">
              {hardware.ledState || 'READY'}
            </Badge>
          </div>
          <div className="text-sm font-mono space-y-1 text-deep-graphite">
            <div>Buzzer: <strong className={hardware.buzzerOn ? 'text-emergency-red' : 'text-safe-green'}>{hardware.buzzerOn ? 'ON' : 'OFF'}</strong></div>
            <div>12V Fan: <strong className={hardware.fanOn ? 'text-cobalt' : 'text-deep-graphite/70'}>{hardware.fanOn ? 'ON' : 'OFF'}</strong></div>
          </div>
          <div className="text-[10px] font-mono text-deep-graphite/60">
            IMU Die Temp: {climate.imuTempC !== null ? `${climate.imuTempC.toFixed(1)}°C` : 'N/A'}
          </div>
        </div>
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

      {/* 4. SENSOR HARDWARE DIAGNOSTICS TABLE */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Connected ESP32 Hardware Channel Registry
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/50">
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
                  <td className="py-3 px-3 font-bold text-deep-graphite">{item.id}</td>
                  <td className="py-3 px-3 text-deep-graphite/80">{item.model}</td>
                  <td className="py-3 px-3 text-deep-graphite/60">{item.pin}</td>
                  <td className="py-3 px-3 text-deep-graphite/70">{item.sampleRate}</td>
                  <td className="py-3 px-3 font-semibold text-deep-graphite">{item.reading}</td>
                  <td className="py-3 px-3">
                    <Badge
                      variant={
                        item.status === 'CRITICAL'
                          ? 'danger'
                          : item.status === 'WARNING' || item.status === 'OFFLINE'
                          ? 'warning'
                          : 'safe'
                      }
                      size="sm"
                    >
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
