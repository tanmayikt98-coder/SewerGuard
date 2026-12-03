import React, { useState } from 'react';
import { SewerProvider } from './context/SewerContext';
import { Sidebar } from './components/layout/Sidebar';
import type { PageId } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { SimulationBar } from './components/layout/SimulationBar';

import { DashboardPage } from './pages/DashboardPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { WorkerRfidPage } from './pages/WorkerRfidPage';
import { EntryAuthPage } from './pages/EntryAuthPage';
import { EmergencyAlertsPage } from './pages/EmergencyAlertsPage';
import { WorkerMovementPage } from './pages/WorkerMovementPage';
import { VentilationPage } from './pages/VentilationPage';
import { SensorHistoryPage } from './pages/SensorHistoryPage';
import { SettingsPage } from './pages/SettingsPage';

const AppContent: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setCurrentPage} />;
      case 'live-monitoring':
        return <LiveMonitoringPage />;
      case 'rfid-management':
        return <WorkerRfidPage />;
      case 'entry-authorization':
        return <EntryAuthPage />;
      case 'emergency-alerts':
        return <EmergencyAlertsPage />;
      case 'worker-movement':
        return <WorkerMovementPage />;
      case 'ventilation':
        return <VentilationPage />;
      case 'sensor-history':
        return <SensorHistoryPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setCurrentPage} />;
    }
  };

  return (
    <div className="min-h-screen bg-warm-ivory text-deep-graphite flex overflow-x-hidden">
      {/* 1. Cobalt Blue Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onSelectPage={setCurrentPage}
        isOpen={sidebarOpen}
        onToggleOpen={() => setSidebarOpen(!sidebarOpen)}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 w-full">
        {/* Top Header (Static document flow so cards never scroll underneath it) */}
        <Header
          currentPage={currentPage}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />

        {/* Interactive Demo Simulation Controls Bar */}
        <SimulationBar />

        {/* Dynamic Page Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
          {renderPage()}
        </main>

        {/* Industrial Footer */}
        <footer className="border-t border-bomb-beige/60 py-4 px-6 text-center text-xs font-mono text-deep-graphite/60 bg-warm-ivory">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              <span className="font-bold text-cobalt">SEWERGUARD</span> — Smart Sewer Entry & Worker Safety Automation System
            </div>
            <div className="flex items-center gap-4 text-[11px]">
              <span>Hardware: ESP32 + MQ-7 + MQ-4 + Dual JSN-SR04T + MPU6050 + MFRC522</span>
              <span>Prototype Safety Monitor</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export function App() {
  return (
    <SewerProvider>
      <AppContent />
    </SewerProvider>
  );
}

export default App;
