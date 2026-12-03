import React from 'react';
import {
  LayoutDashboard,
  Activity,
  CreditCard,
  KeyRound,
  AlertOctagon,
  Footprints,
  Fan,
  History,
  Settings,
  Shield,
  Wifi,
  Users,
  X,
  Server,
} from 'lucide-react';
import { useSewer } from '../../context/SewerContext';

export type PageId =
  | 'dashboard'
  | 'live-monitoring'
  | 'rfid-management'
  | 'entry-authorization'
  | 'emergency-alerts'
  | 'worker-movement'
  | 'ventilation'
  | 'sensor-history'
  | 'settings';

interface SidebarProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onSelectPage,
  isOpen,
  onToggleOpen,
}) => {
  const { systemStatus, alerts, rfidWorkers, backendState } = useSewer();

  const unreadAlerts = alerts.filter((a) => !a.resolved).length;
  const undergroundCount = rfidWorkers.filter((w) => w.locationStatus === 'UNDERGROUND').length;

  const navItems: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'live-monitoring', label: 'Live Sensor Monitoring', icon: Activity },
    { id: 'rfid-management', label: 'Worker RFID Management', icon: CreditCard },
    { id: 'entry-authorization', label: 'Entry Authorization', icon: KeyRound },
    { id: 'emergency-alerts', label: 'Emergency Alerts', icon: AlertOctagon, badge: unreadAlerts },
    { id: 'worker-movement', label: 'Worker Movement', icon: Footprints },
    { id: 'ventilation', label: 'Ventilation & Fan', icon: Fan },
    { id: 'sensor-history', label: 'Sensor History', icon: History },
    { id: 'settings', label: 'System Settings', icon: Settings },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-deep-graphite/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={onToggleOpen}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-cobalt text-white flex flex-col shadow-2xl border-r border-cobalt-600/80 overflow-hidden transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="px-4 py-4 border-b border-white/15 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white text-cobalt flex items-center justify-center shadow-lg font-bold shrink-0">
              <Shield className="w-4 h-4 text-cobalt" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[13px] font-extrabold font-industrial tracking-wide text-white whitespace-nowrap">
                SEWERGUARD
              </h1>
              <p className="text-[9.5px] font-mono tracking-wider text-bomb-beige uppercase whitespace-nowrap">
                Safety Command Center
              </p>
            </div>
          </div>

          <button
            onClick={onToggleOpen}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* System Status Pill */}
        <div className="px-4 py-2.5 bg-cobalt-700/60 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] font-mono shrink-0">
          <span className="text-bomb-beige uppercase tracking-wider">STATUS</span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] ${
              systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
                ? 'bg-red-700 text-white animate-pulse'
                : systemStatus === 'WARNING'
                ? 'bg-amber-400 text-deep-graphite'
                : 'bg-safe-green text-white'
            }`}
          >
            ● {systemStatus}
          </span>
        </div>

        {/* Scrollable Navigation Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectPage(item.id);
                  if (window.innerWidth < 1024) onToggleOpen();
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl font-medium text-xs tracking-wide transition-all duration-150 text-left ${
                  isActive
                    ? 'bg-warm-ivory text-cobalt font-bold shadow-md'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cobalt' : 'text-bomb-beige'}`} />
                  <span className="truncate">
                    <span className="opacity-60 mr-1 font-mono text-[10px]">{idx + 1}.</span>
                    {item.label}
                  </span>
                </div>

                {item.badge !== undefined && item.badge > 0 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full font-bold bg-emergency-red text-white shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Status Footer */}
        <div className="p-3.5 border-t border-white/15 bg-cobalt-800/85 space-y-2 text-[11px] font-mono shrink-0">
          <div className="flex items-center justify-between text-bomb-beige/90">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-bomb-beige shrink-0" />
              <span>Underground Crew</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/15 text-white font-bold">
              {undergroundCount} active
            </span>
          </div>

          <div className="flex items-center justify-between text-white/80">
            <span className="flex items-center gap-1.5">
              <Server className={`w-3.5 h-3.5 shrink-0 ${backendState.connected ? 'text-emerald-300' : 'text-slate-300'}`} />
              <span>FastAPI API</span>
            </span>
            <span className={`font-bold ${backendState.connected ? 'text-emerald-300' : 'text-slate-300'}`}>
              {backendState.connected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          <div className="flex items-center justify-between text-white/80">
            <span className="flex items-center gap-1.5">
              <Wifi className={`w-3.5 h-3.5 shrink-0 ${backendState.deviceOnline ? 'text-emerald-300' : 'text-slate-300'}`} />
              <span>ESP32 Node</span>
            </span>
            <span className={`font-bold ${backendState.deviceOnline ? 'text-emerald-300' : 'text-slate-300'}`}>
              {backendState.deviceOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          <div className="pt-1.5 text-[10px] text-white/50 text-center tracking-wider border-t border-white/10">
            SEWERGUARD v2.5 // HARDWARE SYNC
          </div>
        </div>
      </aside>
    </>
  );
};
