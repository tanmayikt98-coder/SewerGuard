import React from 'react';
import {
  Footprints,
  Compass,
  Heart,
  AlertTriangle,
  Activity,
  User,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';

export const WorkerMovementPage: React.FC = () => {
  const {
    workerMovement,
    entryAuth,
    hardware,
    dataMode,
    toggleWorkerImmobility,
    triggerFallEvent,
    settings,
    activeSimulations,
  } = useSewer();

  const isSensorOnline = dataMode === 'SIMULATOR' || Boolean(hardware.deviceOnline && workerMovement.mpuOnline);
  const isImmobile = isSensorOnline && !workerMovement.isMoving;
  const timeoutLimit = settings.immobilityAlertTimeoutSec;
  const countdownRemaining = Math.max(0, timeoutLimit - workerMovement.immobileSeconds);
  const countdownProgressPct = Math.min(100, (workerMovement.immobileSeconds / timeoutLimit) * 100);

  return (
    <div className="space-y-6">
      {/* 1. TOP MAN-DOWN POSTURE HERO */}
      <div
        className={`rounded-2xl border p-6 transition-all duration-300 shadow-sm ${
          !isSensorOnline
            ? 'bg-slate-50 border-slate-300 text-deep-graphite'
            : workerMovement.fallDetected
            ? 'bg-emergency-red text-white border-emergency-red animate-pulse'
            : isImmobile && workerMovement.immobileSeconds > 15
            ? 'bg-amber-500/15 text-amber-900 border-amber-500/40'
            : 'bg-white border-bomb-beige/80 text-deep-graphite'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div
              className={`p-4 rounded-2xl ${
                !isSensorOnline
                  ? 'bg-slate-500 text-white'
                  : workerMovement.fallDetected
                  ? 'bg-white text-emergency-red shadow-lg'
                  : isImmobile
                  ? 'bg-amber-500 text-white'
                  : 'bg-cobalt text-white'
              }`}
            >
              <Footprints className="w-8 h-8" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-xs font-mono uppercase tracking-widest opacity-75">
                  MPU-6050 6-DOF INERTIAL MEASUREMENT UNIT (I2C SDA:33 SCL:22)
                </span>
                <Badge
                  variant={
                    !isSensorOnline
                      ? 'offline'
                      : workerMovement.fallDetected
                      ? 'critical'
                      : isImmobile && workerMovement.immobileSeconds > 15
                      ? 'warning'
                      : 'safe'
                  }
                  size="sm"
                  dot
                >
                  {!isSensorOnline
                    ? 'SENSOR OFFLINE'
                    : workerMovement.fallDetected
                    ? 'MAN-DOWN FALL CRITICAL'
                    : isImmobile
                    ? `STATIONARY (${workerMovement.immobileSeconds}s)`
                    : 'ACTIVE MOVEMENT'}
                </Badge>
              </div>

              <h2 className="text-2xl lg:text-3xl font-extrabold editorial-header tracking-tight">
                Entrant Biotelemetry &amp; Physical Motion Envelope
              </h2>

              <p className="text-xs font-mono opacity-80 mt-1 max-w-xl">
                Worker:{' '}
                {hardware.workerPresent && hardware.workerUid && hardware.workerUid !== 'NONE'
                  ? `${entryAuth.authorizedWorker?.name || 'Authorized Entrant'} (${hardware.workerUid})`
                  : entryAuth.authorizedWorker?.name || 'No Worker Checked In'}{' '}
                // {!isSensorOnline ? 'MPU6050 OFFLINE — disconnected IMU never classified as normal movement.' : 'Continuous 20 Hz IMU impact & posture sensing.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={triggerFallEvent}
              className="px-4 py-2.5 rounded-xl bg-emergency-red hover:bg-emergency-red-dark text-white font-mono text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Simulate High-G Fall Impact</span>
            </button>

            <button
              onClick={toggleWorkerImmobility}
              className={`px-4 py-2.5 rounded-xl font-mono text-xs font-bold border transition-all ${
                activeSimulations.immobility
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-warm-ivory text-deep-graphite border-bomb-beige hover:bg-bomb-beige/40'
              }`}
            >
              {activeSimulations.immobility ? 'Resume Worker Walking' : 'Simulate Loss of Motion'}
            </button>
          </div>
        </div>
      </div>

      {/* 2. ACCELEROMETER 3-AXIS GAUGE & POSTURE MODEL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 6 Cols: Posture & Fall Countdown */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-cobalt" />
                <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                  Worker Posture Recognition
                </h3>
              </div>
              <Badge
                variant={workerMovement.posture === 'FALLEN' ? 'danger' : 'cobalt'}
                size="sm"
              >
                {workerMovement.posture}
              </Badge>
            </div>

            {/* Visual Silhouette representation */}
            <div className="h-44 rounded-xl bg-warm-ivory/60 border border-bomb-beige/60 flex items-center justify-center relative overflow-hidden">
              <div className="absolute inset-0 bg-grid-pattern opacity-30" />

              <div
                className={`flex flex-col items-center transition-all duration-500 transform ${
                  workerMovement.posture === 'FALLEN'
                    ? 'rotate-90 text-emergency-red'
                    : workerMovement.posture === 'CROUCHING'
                    ? 'scale-y-75 text-amber-700'
                    : 'text-cobalt'
                }`}
              >
                <div className="w-12 h-12 rounded-full border-4 border-current flex items-center justify-center mb-1">
                  <div className="w-4 h-4 rounded-full bg-current" />
                </div>
                <div className="w-10 h-16 rounded-xl border-4 border-current bg-current/20" />
                <div className="flex gap-2 -mt-1">
                  <div className="w-3 h-12 rounded-full border-2 border-current bg-current" />
                  <div className="w-3 h-12 rounded-full border-2 border-current bg-current" />
                </div>
              </div>

              {workerMovement.fallDetected && (
                <div className="absolute inset-x-0 bottom-3 text-center">
                  <span className="px-3 py-1 rounded-full bg-emergency-red text-white text-xs font-mono font-bold animate-bounce shadow">
                    HIGH-G IMPACT REGISTERED (&gt;3.2G)
                  </span>
                </div>
              )}
            </div>

            {/* Immobility Timer Countdown Bar */}
            <div className="mt-5 space-y-2">
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-deep-graphite/70 font-semibold">
                  Stationary Inactivity Countdown:
                </span>
                <span
                  className={`font-bold ${
                    countdownRemaining === 0 ? 'text-emergency-red' : 'text-deep-graphite'
                  }`}
                >
                  {isImmobile ? `${countdownRemaining}s until SOS` : 'Worker in active motion'}
                </span>
              </div>

              <div className="w-full bg-bomb-beige/40 h-3 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    countdownProgressPct >= 80
                      ? 'bg-emergency-red'
                      : countdownProgressPct >= 40
                      ? 'bg-amber-500'
                      : 'bg-safe-green'
                  }`}
                  style={{ width: `${countdownProgressPct}%` }}
                />
              </div>

              <div className="flex justify-between text-[10px] font-mono text-deep-graphite/50">
                <span>0s (Active)</span>
                <span>Warning: 15s</span>
                <span>Critical SOS: {timeoutLimit}s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right 6 Cols: 3-Axis Accelerometer & Gyro Telemetry */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-cobalt" />
              <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
                Tri-Axial Inertial Telemetry (MPU6050)
              </h3>
            </div>
            <span className="text-xs font-mono text-deep-graphite/50">I2C SDA:33 SCL:22 @ 100kHz</span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs font-mono">
            {/* Accel X */}
            <div className="bg-warm-ivory p-3.5 rounded-xl border border-bomb-beige/60">
              <span className="text-[10px] uppercase text-deep-graphite/60">X-Axis Lateral</span>
              <div className="text-xl font-bold font-mono text-deep-graphite mt-1">
                {workerMovement.accelX !== null ? `${workerMovement.accelX.toFixed(2)} m/s²` : '--'}
              </div>
              <div className="w-full bg-bomb-beige/50 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-cobalt h-full"
                  style={{ width: `${Math.min(100, Math.abs(workerMovement.accelX ?? 0) * 5)}%` }}
                />
              </div>
            </div>

            {/* Accel Y */}
            <div className="bg-warm-ivory p-3.5 rounded-xl border border-bomb-beige/60">
              <span className="text-[10px] uppercase text-deep-graphite/60">Y-Axis Sagittal</span>
              <div className="text-xl font-bold font-mono text-deep-graphite mt-1">
                {workerMovement.accelY !== null ? `${workerMovement.accelY.toFixed(2)} m/s²` : '--'}
              </div>
              <div className="w-full bg-bomb-beige/50 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-cobalt h-full"
                  style={{ width: `${Math.min(100, Math.abs(workerMovement.accelY ?? 0) * 5)}%` }}
                />
              </div>
            </div>

            {/* Accel Z */}
            <div className="bg-warm-ivory p-3.5 rounded-xl border border-bomb-beige/60">
              <span className="text-[10px] uppercase text-deep-graphite/60">Z-Axis Vertical</span>
              <div className="text-xl font-bold font-mono text-deep-graphite mt-1">
                {workerMovement.accelZ !== null ? `${workerMovement.accelZ.toFixed(2)} m/s²` : '--'}
              </div>
              <div className="w-full bg-bomb-beige/50 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-safe-green h-full"
                  style={{ width: `${Math.min(100, Math.abs(workerMovement.accelZ ?? 0) * 8)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Secondary Gyro & Heart Rate */}
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="bg-warm-ivory p-3.5 rounded-xl border border-bomb-beige/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-deep-graphite/60">Z-Gyro Angular</span>
                <div className="text-lg font-bold text-deep-graphite mt-0.5">
                  {workerMovement.gyroZ !== null ? `${workerMovement.gyroZ.toFixed(2)} rad/s` : '--'}
                </div>
              </div>
              <Activity className="w-5 h-5 text-cobalt" />
            </div>

            <div className="bg-warm-ivory p-3.5 rounded-xl border border-bomb-beige/60 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase text-deep-graphite/60">Heart Rate Sensor</span>
                <div className="text-sm font-bold text-deep-graphite/70 mt-0.5 flex items-center gap-1">
                  <span>{workerMovement.heartRateBpm !== null ? `${workerMovement.heartRateBpm} BPM` : 'Not Installed'}</span>
                </div>
              </div>
              <Heart className="w-5 h-5 text-deep-graphite/30" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
