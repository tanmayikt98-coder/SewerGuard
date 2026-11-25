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
  const { systemStatus, alerts, rfidWorkers, settings, backendState } = useSewer();

  const unreadAlerts = alerts.filter((a) => !a.resolved).length;
  const undergroundCount = rfidWorkers.filter((w) => w.locationStatus === 'UNDERGROUND').length;

  const navItems: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard },
    { id: 'live-monitoring', label: '2. Live Sensor Monitoring', icon: Activity },
    { id: 'rfid-management', label: '3. Worker RFID Management', icon: CreditCard },
    { id: 'entry-authorization', label: '4. Entry Authorization', icon: KeyRound },
    { id: 'emergency-alerts', label: '5. Emergency Alerts', icon: AlertOctagon, badge: unreadAlerts },
    { id: 'worker-movement', label: '6. Worker Movement', icon: Footprints },
    { id: 'ventilation', label: '7. Ventilation & Fan', icon: Fan },
    { id: 'sensor-history', label: '8. Sensor History', icon: History },
    { id: 'settings', label: '9. System Settings', icon: Settings },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-deep-graphite/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={onToggleOpen}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-cobalt text-white flex flex-col justify-between shadow-2xl border-r border-cobalt-600/80 overflow-x-hidden transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top: Brand Identity */}
        <div>
          <div className="px-5 py-5 border-b border-white/15 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white text-cobalt flex items-center justify-center shadow-lg font-bold shrink-0">
                <Shield className="w-5 h-5 text-cobalt" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-extrabold editorial-header tracking-normal text-white truncate">
                  SEWERGUARD
                </h1>
                <p className="text-[10px] font-mono tracking-wider text-bomb-beige uppercase truncate">
                  Safety Command Center
                </p>
              </div>
            </div>

            <button
              onClick={onToggleOpen}
              className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Status Pill */}
          <div className="px-5 py-3 bg-cobalt-700/60 border-b border-white/10 flex items-center justify-between text-xs font-mono">
            <span className="text-bomb-beige">SYSTEM STATUS</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold uppercase text-[11px] ${
                systemStatus === 'CRITICAL' || systemStatus === 'EVACUATE'
                  ? 'bg-emergency-red text-white animate-pulse'
                  : systemStatus === 'WARNING'
                  ? 'bg-amber-400 text-deep-graphite'
                  : 'bg-safe-green text-white'
              }`}
            >
              ● {systemStatus}
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1.5 overflow-y-auto max-h-[calc(100vh-280px)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectPage(item.id);
                    if (window.innerWidth < 1024) onToggleOpen();
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-xs tracking-wide transition-all duration-200 text-left ${
                    isActive
                      ? 'bg-warm-ivory text-cobalt font-bold shadow-md'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-cobalt' : 'text-bomb-beige'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                        isActive
                          ? 'bg-emergency-red text-white'
                          : 'bg-emergency-red text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Hardware & Attendant Panel */}
        <div className="p-4 border-t border-white/15 bg-cobalt-800/80 space-y-2.5 text-xs font-mono">
          <div className="flex items-center justify-between text-bomb-beige/90">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-bomb-beige" />
              <span>Underground Crew:</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/15 text-white font-bold">
              {undergroundCount} active
            </span>
          </div>

          <div className="flex items-center justify-between text-white/70 text-[11px]">
            <span className="flex items-center gap-1.5">
              <Server className={`w-3.5 h-3.5 ${backendState.connected ? 'text-safe-green' : 'text-emergency-red animate-pulse'}`} />
              <span>FastAPI Backend:</span>
            </span>
            <span className={`font-bold ${backendState.connected ? 'text-safe-green' : 'text-emergency-red'}`}>
              {backendState.connected ? 'ONLINE (8001)' : 'OFFLINE'}
            </span>
          </div>

          <div className="flex items-center justify-between text-white/70 text-[11px]">
            <span className="flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-safe-green" />
              <span>ESP32 Node 01:</span>
            </span>
            <span className="text-safe-green font-bold">{settings.esp32Status}</span>
          </div>

          <div className="pt-2 text-[10px] text-white/50 text-center tracking-wider border-t border-white/10">
            SEWERGUARD v2.4 // REL. 2026-Q4
          </div>
        </div>
      </aside>
    </>
  );
};
