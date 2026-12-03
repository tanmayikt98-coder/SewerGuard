import React, { useState } from 'react';
import {
  CreditCard,
  UserCheck,
  Plus,
  Shield,
  Clock,
  CheckCircle2,
  XCircle,
  Heart,
  Award,
} from 'lucide-react';
import { useSewer } from '../context/SewerContext';
import { Badge } from '../components/common/Badge';

export const WorkerRfidPage: React.FC = () => {
  const {
    rfidWorkers,
    workerScans,
    hardware,
    lastScan,
    triggerRfidScan,
    addWorkerBadge,
    updateWorkerLocation,
  } = useSewer();

  // New worker modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Safety Inspector');
  const [newBlood, setNewBlood] = useState('O+');
  const [newCert, setNewCert] = useState('Confined Space L2');
  const [newUid, setNewUid] = useState(
    () => `SG-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newUid) return;
    setRegisterError(null);
    setIsSubmitting(true);
    try {
      await addWorkerBadge({
        name: newName,
        rfidUid: newUid,
        role: newRole,
        bloodGroup: newBlood,
        certifications: [newCert, 'Gas Safety Basic'],
      });
      setNewName('');
      setNewUid(`SG-${Math.floor(1000 + Math.random() * 9000)}`);
      setShowAddModal(false);
    } catch (err: unknown) {
      setRegisterError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const undergroundWorkers = rfidWorkers.filter((w) => w.locationStatus === 'UNDERGROUND');
  const surfaceWorkers = rfidWorkers.filter((w) => w.locationStatus === 'SURFACE');

  return (
    <div className="space-y-6">
      {/* 1. TOP STATS ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-mono uppercase text-deep-graphite/60 font-semibold">
              Total Enrolled Badges
            </span>
            <div className="text-3xl font-extrabold font-mono text-deep-graphite mt-1">
              {rfidWorkers.length}
            </div>
            <p className="text-[11px] font-mono text-deep-graphite/50 mt-1">
              RC522 13.56MHz Mifare Classic
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-cobalt/10 text-cobalt">
            <CreditCard className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-mono uppercase text-deep-graphite/60 font-semibold">
              Currently Underground
            </span>
            <div className="text-3xl font-extrabold font-mono text-cobalt mt-1">
              {undergroundWorkers.length}
            </div>
            <p className="text-[11px] font-mono text-deep-graphite/50 mt-1">
              Active in Manhole Sector #04
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-safe-green/15 text-safe-green">
            <UserCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-bomb-beige/80 p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-mono uppercase text-deep-graphite/60 font-semibold">
              Surface Support Crew
            </span>
            <div className="text-3xl font-extrabold font-mono text-deep-graphite mt-1">
              {surfaceWorkers.length}
            </div>
            <p className="text-[11px] font-mono text-deep-graphite/50 mt-1">
              Ready for extraction/relief
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-bomb-beige/40 text-deep-graphite">
            <Shield className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 2. INTERACTIVE RFID SCAN TERMINAL SIMULATOR */}
      <div className="bg-gradient-to-r from-deep-graphite to-cobalt-900 text-warm-ivory rounded-2xl p-6 shadow-md border border-bomb-beige/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded bg-cobalt text-[10px] font-mono uppercase tracking-wider font-bold">
                MFRC522 RFID Hardware Reader
              </span>
              <Badge variant={hardware.deviceOnline && hardware.rfidOnline ? 'safe' : 'offline'} size="sm">
                {hardware.deviceOnline && hardware.rfidOnline ? 'READER ONLINE' : 'READER OFFLINE'}
              </Badge>
              <span className="text-xs font-mono text-bomb-beige">SPI SS:5 RST:21 SCK:18 MISO:19 MOSI:23</span>
            </div>
            <h3 className="text-xl font-bold editorial-header text-white">
              Physical Manhole Collar Tap Simulator
            </h3>
            <p className="text-xs font-mono text-warm-ivory/70 mt-1">
              Select any worker badge below to simulate tapping against the manhole rim scanner.
            </p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="self-start md:self-center px-4 py-2 rounded-xl bg-warm-ivory hover:bg-white text-cobalt font-mono text-xs font-bold flex items-center gap-1.5 shadow-md transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Enroll New Badge</span>
          </button>
        </div>

        {/* Quick tap worker selection buttons */}
        <div className="mt-4">
          <div className="text-xs font-mono text-bomb-beige uppercase mb-2">
            Click to tap badge on hardware reader:
          </div>
          <div className="flex flex-wrap gap-2">
            {rfidWorkers.map((w) => (
              <button
                key={w.id}
                onClick={() => triggerRfidScan(w.id)}
                className={`px-3 py-2 rounded-xl font-mono text-xs font-medium border flex items-center gap-2 transition-all active:scale-95 ${
                  w.authorized
                    ? 'bg-white/10 hover:bg-white/20 border-bomb-beige/30 text-warm-ivory'
                    : 'bg-emergency-red/20 hover:bg-emergency-red/30 border-emergency-red/40 text-red-200'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 text-bomb-beige" />
                <span>{w.name}</span>
                <span className="text-[10px] opacity-70">[{w.rfidUid}]</span>
                {w.authorized ? (
                  <span className="w-2 h-2 rounded-full bg-safe-green" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emergency-red" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Latest Scan Terminal Feed */}
        {lastScan && (
          <div className="mt-4 p-4 rounded-xl bg-black/40 border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs">
            <div className="flex items-center gap-3">
              <div
                className={`p-2 rounded-lg ${
                  lastScan.success ? 'bg-safe-green/20 text-safe-green' : 'bg-emergency-red/20 text-emergency-red'
                }`}
              >
                {lastScan.success ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </div>
              <div>
                <div className="font-bold text-sm text-white">
                  {lastScan.success ? 'ENTRY APPROVED — RFID ACCESS GRANTED' : 'ENTRY DENIED — UNREGISTERED CARD'}
                </div>
                <div className="text-warm-ivory/80 text-xs mt-0.5">{lastScan.message}</div>
              </div>
            </div>
              <div className="flex items-center gap-2">
                {!lastScan.success && (
                  <button
                    onClick={() => {
                      setNewUid(lastScan.scannedUid);
                      setShowAddModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cobalt hover:bg-cobalt-light text-white font-bold text-[11px]"
                  >
                    Enroll Tag {lastScan.scannedUid}
                  </button>
                )}
                <div className="text-[11px] text-warm-ivory/60 flex items-center gap-1 self-end sm:self-center">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Timestamp: {lastScan.timestamp}</span>
                </div>
              </div>
          </div>
        )}
      </div>

      {/* 2B. RECENT RFID ENTRY & ACCESS SCAN LOG */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              RFID Entry &amp; Access Audit Log (GET /api/workers/scans)
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/55">
            {workerScans.length} recent scan event(s)
          </span>
        </div>

        {workerScans.length === 0 ? (
          <div className="py-6 text-center text-xs font-mono text-deep-graphite/50 bg-warm-ivory/40 rounded-xl border border-bomb-beige/40">
            No RFID card scan events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-bomb-beige/60 text-deep-graphite/60 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Card UID</th>
                  <th className="py-2.5 px-3">Worker Name</th>
                  <th className="py-2.5 px-3">Authorization Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bomb-beige/40">
                {workerScans.map((scan) => {
                  const approved = scan.result === 'authorized';
                  return (
                    <tr key={scan.id} className="hover:bg-warm-ivory/50 transition-colors">
                      <td className="py-2.5 px-3 text-deep-graphite/70 whitespace-nowrap">
                        {new Date(scan.scanned_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-deep-graphite">{scan.rfid_uid}</td>
                      <td className="py-2.5 px-3 text-deep-graphite/85">
                        {scan.worker_name || 'Unregistered / Unknown Card'}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={approved ? 'safe' : 'danger'} size="sm">
                          {approved ? 'ENTRY APPROVED' : 'ENTRY DENIED'}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. WORKER BADGE DIRECTORY TABLE */}
      <div className="bg-white rounded-2xl border border-bomb-beige/80 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4 border-b border-bomb-beige/40 pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-cobalt" />
            <h3 className="text-sm font-bold editorial-header uppercase tracking-wider text-deep-graphite">
              Personnel Safety Credentials & Authorization Registry
            </h3>
          </div>
          <span className="text-xs font-mono text-deep-graphite/50">
            Compliant with OSHA 1910.146 Confined Space Standard
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rfidWorkers.map((worker) => (
            <div
              key={worker.id}
              className={`rounded-2xl border p-5 transition-all flex flex-col justify-between ${
                worker.locationStatus === 'UNDERGROUND'
                  ? 'bg-cobalt/5 border-cobalt/40 shadow-sm'
                  : 'bg-warm-ivory/50 border-bomb-beige/70'
              }`}
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${
                        worker.authorized ? 'bg-cobalt text-white' : 'bg-emergency-red text-white'
                      }`}
                    >
                      {worker.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-deep-graphite">{worker.name}</h4>
                      <p className="text-[11px] font-mono text-deep-graphite/60">{worker.role}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
                        worker.source === 'BACKEND'
                          ? 'bg-safe-green/15 text-safe-green border border-safe-green/30'
                          : 'bg-amber-500/15 text-amber-700 border border-amber-500/30'
                      }`}
                    >
                      {worker.source === 'BACKEND' ? 'BACKEND API' : 'SIMULATED'}
                    </span>
                    <Badge
                      variant={
                        worker.locationStatus === 'UNDERGROUND'
                          ? 'cobalt'
                          : worker.locationStatus === 'SURFACE'
                          ? 'safe'
                          : 'sand'
                      }
                      size="sm"
                    >
                      {worker.locationStatus}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-2 text-xs font-mono bg-white p-3 rounded-xl border border-bomb-beige/50">
                  <div className="flex justify-between">
                    <span className="text-deep-graphite/60">RFID UID:</span>
                    <span className="font-bold text-deep-graphite">{worker.rfidUid}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-deep-graphite/60">Blood Group:</span>
                    <span className="flex items-center gap-1 font-bold text-emergency-red">
                      <Heart className="w-3 h-3" /> {worker.bloodGroup}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-deep-graphite/60">Last Scan:</span>
                    <span className="text-deep-graphite/80">{worker.lastScanned || 'N/A'}</span>
                  </div>
                </div>

                <div className="mt-3">
                  <span className="text-[10px] font-mono uppercase text-deep-graphite/50 block mb-1">
                    Certified Capabilities:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {worker.certifications.length > 0 ? (
                      worker.certifications.map((cert, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-bomb-beige/40 text-deep-graphite border border-bomb-beige"
                        >
                          {cert}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] font-mono text-emergency-red">
                        No valid certifications logged!
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Location Status Toggle Buttons */}
              <div className="mt-4 pt-3 border-t border-bomb-beige/40 flex items-center justify-between text-xs font-mono">
                <span className="text-deep-graphite/60">Zone:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => updateWorkerLocation(worker.id, 'SURFACE')}
                    className={`px-2 py-1 rounded text-[11px] ${
                      worker.locationStatus === 'SURFACE'
                        ? 'bg-safe-green text-white font-bold'
                        : 'bg-bomb-beige/30 hover:bg-bomb-beige text-deep-graphite'
                    }`}
                  >
                    Surface
                  </button>
                  <button
                    onClick={() => updateWorkerLocation(worker.id, 'UNDERGROUND')}
                    className={`px-2 py-1 rounded text-[11px] ${
                      worker.locationStatus === 'UNDERGROUND'
                        ? 'bg-cobalt text-white font-bold'
                        : 'bg-bomb-beige/30 hover:bg-bomb-beige text-deep-graphite'
                    }`}
                  >
                    Shaft
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. ENROLL WORKER MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-deep-graphite/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-bomb-beige max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-bomb-beige/60 pb-3">
              <h3 className="text-lg font-bold editorial-header text-deep-graphite">
                Enroll New Worker RFID Tag
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-deep-graphite/50 hover:text-deep-graphite text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddWorker} className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">Full Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Samuel K. Green"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
                />
              </div>

              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">Assigned Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite focus:outline-none focus:border-cobalt"
                >
                  <option value="Lead Inspector">Lead Inspector</option>
                  <option value="Hazmat Specialist">Hazmat Specialist</option>
                  <option value="Pipeline Welder">Pipeline Welder</option>
                  <option value="Safety Attendant">Safety Attendant</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-deep-graphite/70 mb-1 font-semibold">Blood Group</label>
                  <input
                    type="text"
                    value={newBlood}
                    onChange={(e) => setNewBlood(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite"
                  />
                </div>
                <div>
                  <label className="block text-deep-graphite/70 mb-1 font-semibold">Primary Cert</label>
                  <input
                    type="text"
                    value={newCert}
                    onChange={(e) => setNewCert(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite"
                  />
                </div>
              </div>

              <div>
                <label className="block text-deep-graphite/70 mb-1 font-semibold">Assigned RFID UID (e.g. SG-1003)</label>
                <input
                  type="text"
                  value={newUid}
                  onChange={(e) => setNewUid(e.target.value.trim())}
                  pattern="^[A-Za-z0-9:\-]+$"
                  title="Only alphanumeric characters, colons, or hyphens allowed"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-bomb-beige bg-warm-ivory text-deep-graphite font-bold font-mono focus:outline-none focus:border-cobalt"
                />
              </div>

              {registerError && (
                <div className="p-3 rounded-xl bg-emergency-red/10 border border-emergency-red/30 text-emergency-red font-mono text-xs">
                  {registerError}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-bomb-beige text-deep-graphite hover:bg-bomb-beige/20"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-cobalt text-white font-bold hover:bg-cobalt-light shadow-md disabled:opacity-50"
                >
                  {isSubmitting ? 'Registering...' : 'Save & Register Badge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
