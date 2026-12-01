import React, { useState } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  Volume2,
  CheckCircle2,
  Trash2,
  Send,
  PhoneCall,
  Radio,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';
import { soundFx } from '../utils/audioAlert';

export const EmergencyAlertsPage: React.FC = () => {
  const {
    alerts,
    systemStatus,
    triggerEmergencyAlert,
    resolveAlert,
    clearAllAlerts,
    settings,
  } = useSewer();

  const [filter, setFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'UNRESOLVED'>('ALL');
  const [dispatchSent, setDispatchSent] = useState(false);

  const filteredAlerts = alerts.filter((a) => {
    if (filter === 'CRITICAL') return a.severity === 'CRITICAL';
    if (filter === 'WARNING') return a.severity === 'WARNING';
    if (filter === 'UNRESOLVED') return !a.resolved;
    return true;
  });

  const handleTestSiren = () => {
    soundFx.playAlarmPulse();
  };

  const handleSendDispatch = () => {
    setDispatchSent(true);
    setTimeout(() => setDispatchSent(false), 4000);
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP EVACUATION & SIREN HERO */}
      <div
        className={`rounded-2xl border p-6 transition-all duration-300 shadow-sm ${
          systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
            ? 'bg-emergency-red text-white border-emergency-red animate-pulse'
            : 'bg-white border-bomb-beige/80 text-deep-graphite'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div
              className={`p-4 rounded-2xl ${
                systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
                  ? 'bg-white text-emergency-red shadow-lg'
                  : 'bg-emergency-red/15 text-emergency-red'
              }`}
            >
              <AlertOctagon className="w-8 h-8" />
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono uppercase tracking-widest opacity-80">
                  INCIDENT RESPONSE COMMAND & DISPATCH
                </span>
                <Badge
                  variant={systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE' ? 'danger' : 'safe'}
                  size="sm"
                  dot
                >
                  {systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE' ? 'ALARM ACTIVE' : 'STANDBY'}
                </Badge>
              </div>

              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight">
                Emergency Alert & Evacuation Management Center
              </h2>

              <p className="text-xs font-mono opacity-80 mt-1 max-w-xl">
                Real-time fault annunciator, acoustic warning synthesizer, and automated SMS incident escalation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleTestSiren}
              className={`px-4 py-3 rounded-xl font-mono text-xs font-bold flex items-center gap-2 transition-all ${
                systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
                  ? 'bg-white text-emergency-red hover:bg-warm-ivory'
                  : 'bg-warm-ivory border border-bomb-beige text-deep-graphite hover:bg-bomb-beige/40'
              }`}
            >
              <Volume2 className="w-4 h-4 text-cobalt" />
              <span>Test Acoustic Siren</span>
            </button>

            <button
              onClick={() =>
                triggerEmergencyAlert(
                  'MANUAL EVACUATION BROADCAST',
                  'Surface Attendant sounded manual panic siren. Manhole extraction underway.'
                )
              }
              className="px-5 py-3 rounded-xl bg-emergency-red-dark hover:bg-black text-white font-mono text-xs font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all"
            >
              <ShieldAlert className="w-4 h-4 animate-bounce" />
              <span>Sound Master Evacuation</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. AUTOMATED DISPATCH / ESCALATION PROTOCOL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-5 h-5 text-cobalt" />
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                Emergency Dispatch & Automated First Responder Broadcast
              </h3>
            </div>
            <span className="text-xs font-mono text-deep-graphite/60">
              Gateway: GSM / LTE Cat-M1
            </span>
          </div>

          <div className="bg-warm-ivory p-4 rounded-xl border border-bomb-beige/60 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between">
              <span className="text-deep-graphite/60 font-semibold">Configured Emergency Contact:</span>
              <span className="font-bold text-deep-graphite">{settings.emergencyContact}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-deep-graphite/60 font-semibold">Incident Dispatch Payload:</span>
              <span className="text-cobalt font-semibold">JSON + SMS Alert Beacon</span>
            </div>
            <div className="p-3 bg-white rounded-lg border border-bomb-beige/40 text-deep-graphite/80 text-[11px] leading-relaxed">
              [SEWERGUARD SOS] ALERT at Manhole Sector #04 (41.8781°N, 87.6298°W). Gas/Water critical threshold breach or Worker Man-Down triggered. Automatic ventilation max CFM active. Immediate extraction unit requested.
            </div>

            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] text-deep-graphite/60">
                {dispatchSent ? (
                  <span className="text-safe-green font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Dispatch Packet Transmitted to Hazmat Unit!
                  </span>
                ) : (
                  'Ready to broadcast SMS & Webhook trigger.'
                )}
              </span>

              <button
                onClick={handleSendDispatch}
                className="px-4 py-2 rounded-xl bg-cobalt hover:bg-cobalt-light text-white font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Simulate Dispatch Send</span>
              </button>
            </div>
          </div>
        </div>

        {/* Rapid Actions */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h4 className="text-xs font-mono uppercase font-bold tracking-wider text-deep-graphite mb-3 border-b border-bomb-beige/40 pb-2">
              Alarm Protocol Quick Actions
            </h4>

            <div className="space-y-2.5 font-mono text-xs">
              <button
                onClick={() =>
                  triggerEmergencyAlert(
                    'GAS PURGE OVERRIDE',
                    'Ventilation fan throttled to Boost 3 to evacuate toxic gas cloud.'
                  )
                }
                className="w-full py-2.5 px-3 rounded-xl border border-bomb-beige bg-warm-ivory hover:bg-bomb-beige/30 text-deep-graphite font-semibold text-left flex items-center justify-between"
              >
                <span>Trigger Gas Hazard Alarm</span>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </button>

              <button
                onClick={() =>
                  triggerEmergencyAlert(
                    'SURGE WATER EVACUATION',
                    'Rising water breached 50cm danger depth. Ladder egress required.'
                  )
                }
                className="w-full py-2.5 px-3 rounded-xl border border-bomb-beige bg-warm-ivory hover:bg-bomb-beige/30 text-deep-graphite font-semibold text-left flex items-center justify-between"
              >
                <span>Trigger Flood Surge Alarm</span>
                <AlertTriangle className="w-4 h-4 text-blue-600" />
              </button>

              <button
                onClick={clearAllAlerts}
                className="w-full py-2.5 px-3 rounded-xl border border-bomb-beige bg-warm-ivory hover:bg-emergency-red/10 text-deep-graphite font-semibold text-left flex items-center justify-between"
              >
                <span>Clear All Active Incident Logs</span>
                <Trash2 className="w-4 h-4 text-emergency-red" />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-bomb-beige/40 mt-4 text-[11px] font-mono text-deep-graphite/60">
            Acoustic Alarm: {settings.audioAlarmsEnabled ? 'ENABLED (80dB)' : 'MUTED'}
          </div>
        </div>
      </div>

      {/* 3. ALERTS LOG TABLE WITH FILTER TABS */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Incident & Warning Historical Register
            </h3>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 font-mono text-xs">
            {(['ALL', 'UNRESOLVED', 'CRITICAL', 'WARNING'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded-lg transition-all ${
                  filter === tab
                    ? 'bg-cobalt text-white font-bold'
                    : 'bg-warm-ivory text-deep-graphite hover:bg-bomb-beige/30'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredAlerts.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-deep-graphite/40">
              No matching alerts found in registry.
            </div>
          ) : (
            filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  alert.resolved
                    ? 'bg-warm-ivory/40 border-bomb-beige/40 text-deep-graphite/70'
                    : alert.severity === 'CRITICAL'
                    ? 'bg-emergency-red/10 border-emergency-red/40 text-emergency-red-dark shadow-sm'
                    : 'bg-amber-500/10 border-amber-500/40 text-amber-900'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-lg mt-0.5 ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-emergency-red text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="font-bold text-sm text-deep-graphite font-mono">
                        {alert.title}
                      </span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
                          alert.origin === 'HARDWARE'
                            ? 'bg-cobalt/15 text-cobalt border border-cobalt/30'
                            : alert.origin === 'BACKEND'
                            ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                            : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                        }`}
                      >
                        {alert.origin === 'HARDWARE'
                          ? 'ESP32 HARDWARE'
                          : alert.origin === 'BACKEND'
                          ? 'API STORED'
                          : 'SIMULATED'}
                      </span>
                      <Badge
                        variant={alert.severity === 'CRITICAL' ? 'danger' : 'warning'}
                        size="sm"
                      >
                        {alert.severity}
                      </Badge>
                      <span className="text-[10px] font-mono text-deep-graphite/50 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {alert.timestamp}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-deep-graphite/70">{alert.message}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center font-mono text-xs">
                  {alert.resolved ? (
                    <span className="text-safe-green font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> RESOLVED
                    </span>
                  ) : (
                    <button
                      onClick={() => resolveAlert(alert.id)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-bomb-beige hover:bg-safe-green hover:text-white hover:border-safe-green text-deep-graphite font-bold transition-all"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
