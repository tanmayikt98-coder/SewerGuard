import React from 'react';
import {
  Lock,
  Unlock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  User,
  Clock,
  Zap,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';
import { calculateWaterLevelPct } from '../utils/waterLevel';

export const EntryAuthPage: React.FC = () => {
  const {
    entryAuth,
    gas,
    water,
    fan,
    hardware,
    dataMode,
    updatePreCheck,
    authorizeEntryAction,
    sealManholeAction,
    triggerEmergencyAlert,
  } = useSewer();

  // Evaluate real condition tests (never authorize when offline or simulated)
  const isAtmosphereSafe =
    dataMode === 'HARDWARE_LIVE' &&
    gas.coRaw !== null &&
    gas.methaneRaw !== null &&
    gas.coRaw > 10 &&
    gas.coRaw < 2000 &&
    gas.methaneRaw > 10 &&
    gas.methaneRaw < 2000;
  const isWaterSafe =
    dataMode === 'HARDWARE_LIVE' &&
    Boolean(water.water1Online && water.water2Online) &&
    water.distanceCm !== null &&
    water.distanceCm >= 35;
  const isFanPurged = fan.speed > 0 || (dataMode === 'HARDWARE_LIVE' && hardware.safetyStatus === 'SAFE');
  const isRfidVerified = entryAuth.preChecks.rfidVerified;
  const isAttendantChecked = entryAuth.preChecks.surfaceAttendantReady;

  const allChecksPass =
    isAtmosphereSafe &&
    isWaterSafe &&
    isFanPurged &&
    isRfidVerified &&
    isAttendantChecked;

  return (
    <div className="space-y-6">
      {/* 1. TOP INTERLOCK STATUS BANNER */}
      <div
        className={`rounded-2xl border p-6 transition-all duration-300 shadow-sm ${
          entryAuth.coverSolenoidLocked
            ? 'bg-deep-graphite text-warm-ivory border-bomb-beige/40'
            : 'bg-white text-deep-graphite border-bomb-beige/80'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div
              className={`p-4 rounded-2xl ${
                entryAuth.coverSolenoidLocked
                  ? 'bg-emergency-red text-white'
                  : 'bg-safe-green text-white shadow-lg'
              }`}
            >
              {entryAuth.coverSolenoidLocked ? (
                <Lock className="w-8 h-8" />
              ) : (
                <Unlock className="w-8 h-8" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono tracking-widest uppercase opacity-75">
                  SOLENOID RELAY: 12V 2.5A MAGNET INTERLOCK
                </span>
                <Badge
                  variant={entryAuth.coverSolenoidLocked ? 'danger' : 'safe'}
                  size="sm"
                  dot
                >
                  {entryAuth.coverSolenoidLocked ? 'SEALED & LOCKED' : 'UNLOCKED / SAFE ENTRY'}
                </Badge>
              </div>

              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight">
                {entryAuth.coverSolenoidLocked
                  ? 'Manhole Cover Pneumatic Seal Engaged'
                  : 'Safety Clear: Manhole Cover Released'}
              </h2>

              <p className="text-xs font-mono opacity-80 mt-1 max-w-xl">
                {entryAuth.coverSolenoidLocked
                  ? 'Physical lock pin prevents unauthorized access until all 5 atmospheric and biometric interlocks pass.'
                  : 'All atmospheric and worker certifications validated. Worker is clear to descend via ladder.'}
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3">
            {entryAuth.coverSolenoidLocked ? (
              <button
                onClick={authorizeEntryAction}
                disabled={!allChecksPass}
                className={`px-5 py-3 rounded-xl font-mono text-xs font-bold flex items-center gap-2 shadow-md transition-all ${
                  allChecksPass
                    ? 'bg-safe-green hover:bg-safe-green-light text-white cursor-pointer active:scale-95'
                    : 'bg-gray-400 text-gray-200 cursor-not-allowed opacity-60'
                }`}
              >
                <Unlock className="w-4 h-4" />
                <span>Authorize & Release Solenoid</span>
              </button>
            ) : (
              <button
                onClick={sealManholeAction}
                className="px-5 py-3 rounded-xl bg-deep-graphite hover:bg-deep-graphite-dark border border-bomb-beige/40 text-warm-ivory font-mono text-xs font-bold flex items-center gap-2 shadow-md active:scale-95 transition-all"
              >
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Seal Manhole Immediately</span>
              </button>
            )}

            <button
              onClick={() => triggerEmergencyAlert('INTERLOCK ABORT: Manhole Sealed', 'Emergency lockdown triggered manually from Interlock console.')}
              className="px-4 py-3 rounded-xl bg-emergency-red hover:bg-emergency-red-dark text-white font-mono text-xs font-bold flex items-center gap-2 transition-all active:scale-95"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Abort / Emergency Lockdown</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. 5-STEP AUTOMATED SAFETY INTERLOCK CHECKLIST */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Automated Safety Interlock Verification Pipeline
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/60">
            Pass Condition: 5 of 5 checks green
          </span>
        </div>

        <div className="space-y-4">
          {/* Check 1: Atmospheric Gas */}
          <div className="p-4 rounded-xl border border-bomb-beige/60 bg-warm-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg mt-0.5 ${
                  isAtmosphereSafe ? 'bg-safe-green/20 text-safe-green' : 'bg-emergency-red/20 text-emergency-red'
                }`}
              >
                {isAtmosphereSafe ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-sm text-deep-graphite flex items-center gap-2">
                  <span>1. Pre-Entry Atmospheric Testing</span>
                  <Badge variant={isAtmosphereSafe ? 'safe' : 'danger'} size="sm">
                    {isAtmosphereSafe ? 'PASSED' : 'HAZARDOUS'}
                  </Badge>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
                  CO Raw: {gas.coRaw ?? '--'} ADC (warn &ge;2000) | CH4 Raw: {gas.methaneRaw ?? '--'} ADC (warn &ge;2000) | O2 Sensor: Not Installed
                </p>
              </div>
            </div>

            <div className="text-xs font-mono text-deep-graphite/70 font-semibold self-end sm:self-center">
              Transducer: MQ-7 & MQ-4
            </div>
          </div>

          {/* Check 2: Water Level Clear */}
          <div className="p-4 rounded-xl border border-bomb-beige/60 bg-warm-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg mt-0.5 ${
                  isWaterSafe ? 'bg-safe-green/20 text-safe-green' : 'bg-emergency-red/20 text-emergency-red'
                }`}
              >
                {isWaterSafe ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-sm text-deep-graphite flex items-center gap-2">
                  <span>2. Ultrasonic Water Level Clearance</span>
                  <Badge variant={isWaterSafe ? 'safe' : 'danger'} size="sm">
                    {isWaterSafe ? 'CLEAR DRAINAGE' : 'SURGE RISK'}
                  </Badge>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
                  W1: {water.water1Online && water.water1Cm !== null ? `${water.water1Cm.toFixed(1)} cm (${calculateWaterLevelPct(water.water1Cm, water.water1Online) ?? '--'}%)` : 'SENSOR OFFLINE'} | W2: {water.water2Online && water.water2Cm !== null ? `${water.water2Cm.toFixed(1)} cm (${calculateWaterLevelPct(water.water2Cm, water.water2Online) ?? '--'}%)` : 'SENSOR OFFLINE'} (Threshold &ge; 35cm / &lt; 55%)
                </p>
              </div>
            </div>

            <div className="text-xs font-mono text-deep-graphite/70 font-semibold self-end sm:self-center">
              Transducers: Dual JSN-SR04T
            </div>
          </div>

          {/* Check 3: Forced Ventilation Purge */}
          <div className="p-4 rounded-xl border border-bomb-beige/60 bg-warm-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg mt-0.5 ${
                  isFanPurged ? 'bg-safe-green/20 text-safe-green' : 'bg-amber-500/20 text-amber-700'
                }`}
              >
                {isFanPurged ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-sm text-deep-graphite flex items-center gap-2">
                  <span>3. Forced Ventilation Purge Verification</span>
                  <Badge variant={isFanPurged ? 'safe' : 'warning'} size="sm">
                    {isFanPurged ? 'ACTIVE' : 'BLOWER OFF'}
                  </Badge>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
                  Blower Speed: {fan.speed} ({fan.airflowCfm} CFM) | 100% Volume Turnover Target: 3 mins
                </p>
              </div>
            </div>

            <button
              onClick={() => updatePreCheck('ventilationPurged', !entryAuth.preChecks.ventilationPurged)}
              className="px-3 py-1.5 rounded-lg border border-bomb-beige bg-white text-xs font-mono font-medium hover:bg-bomb-beige/30"
            >
              Toggle Blower State
            </button>
          </div>

          {/* Check 4: Valid RFID Scanned */}
          <div className="p-4 rounded-xl border border-bomb-beige/60 bg-warm-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg mt-0.5 ${
                  isRfidVerified ? 'bg-safe-green/20 text-safe-green' : 'bg-emergency-red/20 text-emergency-red'
                }`}
              >
                {isRfidVerified ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-sm text-deep-graphite flex items-center gap-2">
                  <span>4. Certified Worker RFID Badge Verification</span>
                  <Badge variant={isRfidVerified ? 'safe' : 'danger'} size="sm">
                    {isRfidVerified ? 'VALIDATED' : 'UNAUTHORIZED'}
                  </Badge>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
                  Worker: {entryAuth.authorizedWorker?.name || 'None Assigned'} | Confined Space L3
                </p>
              </div>
            </div>

            <button
              onClick={() => updatePreCheck('rfidVerified', !entryAuth.preChecks.rfidVerified)}
              className="px-3 py-1.5 rounded-lg border border-bomb-beige bg-white text-xs font-mono font-medium hover:bg-bomb-beige/30"
            >
              Simulate Badge Pass
            </button>
          </div>

          {/* Check 5: Surface Safety Attendant Ready */}
          <div className="p-4 rounded-xl border border-bomb-beige/60 bg-warm-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg mt-0.5 ${
                  isAttendantChecked ? 'bg-safe-green/20 text-safe-green' : 'bg-amber-500/20 text-amber-700'
                }`}
              >
                {isAttendantChecked ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="font-bold text-sm text-deep-graphite flex items-center gap-2">
                  <span>5. Surface Safety Attendant Confirmation</span>
                  <Badge variant={isAttendantChecked ? 'safe' : 'warning'} size="sm">
                    {isAttendantChecked ? 'CHECKED IN' : 'AWAITING ATTENDANT'}
                  </Badge>
                </h4>
                <p className="text-xs font-mono text-deep-graphite/60 mt-0.5">
                  Dedicated surface observer must maintain visual or audio lifeline tether with entrant.
                </p>
              </div>
            </div>

            <button
              onClick={() => updatePreCheck('surfaceAttendantReady', !entryAuth.preChecks.surfaceAttendantReady)}
              className="px-3 py-1.5 rounded-lg border border-bomb-beige bg-white text-xs font-mono font-medium hover:bg-bomb-beige/30"
            >
              {isAttendantChecked ? 'Revoke Check-in' : 'Confirm Attendant Present'}
            </button>
          </div>
        </div>
      </div>

      {/* 3. CURRENT ACTIVE ENTRY SESSION DETAILS */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite mb-4">
          Current Authorized Entry Session Manifest
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
          <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/50">
            <div className="text-[10px] text-deep-graphite/60 uppercase mb-1 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-cobalt" />
              <span>Assigned Entrant</span>
            </div>
            <div className="text-base font-bold text-deep-graphite">
              {entryAuth.authorizedWorker?.name || 'No Entrant Active'}
            </div>
            <div className="text-[11px] text-deep-graphite/60 mt-0.5">
              Role: {entryAuth.authorizedWorker?.role || 'N/A'}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/50">
            <div className="text-[10px] text-deep-graphite/60 uppercase mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cobalt" />
              <span>Authorization Timestamp</span>
            </div>
            <div className="text-base font-bold text-deep-graphite">
              {entryAuth.entryTimestamp || 'Pending Authorization'}
            </div>
            <div className="text-[11px] text-deep-graphite/60 mt-0.5">
              Max Session Limit: 45 minutes
            </div>
          </div>

          <div className="p-4 rounded-xl bg-warm-ivory border border-bomb-beige/50">
            <div className="text-[10px] text-deep-graphite/60 uppercase mb-1 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-cobalt" />
              <span>Relay Solenoid Power</span>
            </div>
            <div className="text-base font-bold text-safe-green">
              {entryAuth.coverSolenoidLocked ? 'DE-ENERGIZED (LOCKED)' : 'ENERGIZED 12.2V DC (UNLOCKED)'}
            </div>
            <div className="text-[11px] text-deep-graphite/60 mt-0.5">
              Fail-Safe: Spring-return default lock
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
