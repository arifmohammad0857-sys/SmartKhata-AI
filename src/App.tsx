/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { BusinessOnboarding } from './components/BusinessOnboarding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Logo } from './components/Logo';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BusinessDataProvider } from './context/BusinessDataContext';
import { I18nProvider } from './context/I18nContext';
import type { NavSection } from './types';
import { AiAssistantView } from './views/AiAssistantView';
import { DashboardView } from './views/DashboardView';
import { DigitalKhataView } from './views/DigitalKhataView';
import { InventoryView } from './views/InventoryView';
import { InvoiceScannerView } from './views/InvoiceScannerView';
import { ReportsView } from './views/ReportsView';
import { SalesPredictionView } from './views/SalesPredictionView';
import { SettingsView } from './views/SettingsView';
import { SubscriptionView } from './views/SubscriptionView';
import { TransactionsView } from './views/TransactionsView';

const AuthenticatedWorkspace: React.FC = () => {
  const { firebaseUser, authReady, businesses, businessesLoaded, selectedBusiness } = useAuth();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-center gap-4">
        <Logo variant="dark" />
        <div className="text-xs text-slate-500">Initializing secure session...</div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified) {
    return <AuthView />;
  }

  if (!businessesLoaded) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-center gap-4">
        <Logo variant="dark" />
        <div className="text-xs text-slate-500">Loading your business workspaces...</div>
      </div>
    );
  }

  if (businesses.length === 0 || !selectedBusiness) {
    return <BusinessOnboarding />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView onNavigate={setActiveSection} />;
      case 'transactions':
        return <TransactionsView onNavigate={setActiveSection} />;
      case 'invoices':
        return <InvoiceScannerView />;
      case 'khata':
        return <DigitalKhataView />;
      case 'inventory':
        return <InventoryView />;
      case 'forecast':
        return <SalesPredictionView onNavigate={setActiveSection} />;
      case 'assistant':
        return <AiAssistantView />;
      case 'reports':
        return <ReportsView />;
      case 'subscription':
        return <SubscriptionView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView onNavigate={setActiveSection} />;
    }
  };

  return (
    <BusinessDataProvider>
      <AppShell activeSection={activeSection} onNavigate={setActiveSection}>
        {renderSection()}
      </AppShell>
    </BusinessDataProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <AuthenticatedWorkspace />
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
