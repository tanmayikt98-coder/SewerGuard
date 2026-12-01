import React, { useState } from 'react';
import {
  History,
  Download,
  TrendingUp,
  FileSpreadsheet,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';

export const SensorHistoryPage: React.FC = () => {
  const { history, alerts, dataMode } = useSewer();
  const [timeRange, setTimeRange] = useState<'1H' | '6H' | '24H' | '7D'>('1H');

  const downloadJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(history, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `sewerguard_telemetry_${Date.now()}.json`);
    dlAnchor.click();
  };

  const downloadCsv = () => {
    const headers = ['Time', 'Source', 'CO_Raw_ADC', 'Methane_Raw_ADC', 'Water1_cm', 'Water2_cm', 'CO_ppm', 'Methane_ppm', 'FanSpeed'];
    const rows = history.map((d) => [
      d.time,
      d.source ?? 'HARDWARE',
      d.coRaw ?? '',
      d.methaneRaw ?? '',
      d.water1Cm ?? '',
      d.water2Cm ?? '',
      d.co ?? '',
      d.methane ?? '',
      d.fanSpeed,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', encodeURI(csvContent));
    dlAnchor.setAttribute('download', `sewerguard_telemetry_${Date.now()}.csv`);
    dlAnchor.click();
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & EXPORT ACTIONS */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono uppercase tracking-widest text-deep-graphite/60">
              TIME-SERIES TELEMETRY REPOSITORY // GET /api/sensors/history
            </span>
            <Badge variant="cobalt" size="sm">
              BACKEND SYNC ACTIVE
            </Badge>
          </div>
          <h2 className="text-2xl font-bold editorial-header text-deep-graphite">
            Atmospheric & Environmental Historical Telemetry
          </h2>
          <p className="text-xs font-mono text-deep-graphite/60 mt-1">
            Correlated gas ppm fluctuations, ultrasonic water depth tracking, and mechanical purge fan responses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {/* Time range pills */}
          <div className="flex items-center gap-1 bg-warm-ivory p-1 rounded-xl border border-bomb-beige">
            {(['1H', '6H', '24H', '7D'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  timeRange === r
                    ? 'bg-cobalt text-white font-bold'
                    : 'text-deep-graphite hover:bg-bomb-beige/40'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            onClick={downloadCsv}
            className="px-3.5 py-2 rounded-xl bg-warm-ivory hover:bg-bomb-beige/40 border border-bomb-beige text-deep-graphite font-bold flex items-center gap-1.5 transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 text-safe-green" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={downloadJson}
            className="px-3.5 py-2 rounded-xl bg-cobalt hover:bg-cobalt-light text-white font-bold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Download className="w-4 h-4" />
            <span>JSON Payload</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN COMPOSITE TIME-SERIES CHART */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Multi-Metric Correlation Matrix (CO, Methane, Sonar Clearance, Fan Speed)
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/50">
            Range: {timeRange} Buffer ({history.length} samples)
          </span>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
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
              <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace', paddingTop: '10px' }} />
              <Area
                type="monotone"
                dataKey={dataMode === 'SIMULATOR' ? 'co' : 'coRaw'}
                fill="#2346C7"
                fillOpacity={0.2}
                stroke="#2346C7"
                strokeWidth={2}
                name={dataMode === 'SIMULATOR' ? 'CO (ppm)' : 'MQ-7 CO (Raw ADC)'}
              />
              <Line
                type="monotone"
                dataKey={dataMode === 'SIMULATOR' ? 'methane' : 'methaneRaw'}
                stroke="#D64545"
                strokeWidth={2}
                name={dataMode === 'SIMULATOR' ? 'Methane (ppm)' : 'MQ-4 Methane (Raw ADC)'}
              />
              <Line type="monotone" dataKey="water1Cm" stroke="#0891b2" strokeWidth={2} strokeDasharray="5 5" name="Water #1 (cm)" />
              <Line type="monotone" dataKey="water2Cm" stroke="#16a34a" strokeWidth={2} strokeDasharray="3 3" name="Water #2 (cm)" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. HISTORICAL INCIDENTS LOG TABLE */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Historical Incident Chronology & Safety Excursions
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/50">Audit Trail Immutable</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-bomb-beige/60 text-deep-graphite/60 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Event Timestamp</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3">Trigger Source</th>
                <th className="py-2.5 px-3">Incident Title</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Resolution State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bomb-beige/40">
              {alerts.map((alert) => (
                <tr key={alert.id} className="hover:bg-warm-ivory/50 transition-colors">
                  <td className="py-3 px-3 font-bold text-deep-graphite">{alert.timestamp}</td>
                  <td className="py-3 px-3">
                    <Badge variant={alert.severity === 'CRITICAL' ? 'danger' : 'warning'} size="sm">
                      {alert.severity}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-deep-graphite/70">{alert.source}</td>
                  <td className="py-3 px-3 font-semibold text-deep-graphite">{alert.title}</td>
                  <td className="py-3 px-3 text-deep-graphite/70 max-w-xs truncate">{alert.message}</td>
                  <td className="py-3 px-3">
                    <span className={alert.resolved ? 'text-safe-green font-bold' : 'text-emergency-red font-bold'}>
                      {alert.resolved ? 'RESOLVED' : 'ACTIVE'}
                    </span>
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
