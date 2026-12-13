import React from 'react';
import { AppProvider, useAppStore } from './store/useAppStore';
import { Layout } from './components/Layout';
import { TodayPage } from './pages/TodayPage';
import { EarTrainingPage } from './pages/EarTrainingPage';
import { SightSingingPage } from './pages/SightSingingPage';
import { PianoLabPage } from './pages/PianoLabPage';
import { ToolsAndSettingsPage } from './pages/ToolsAndSettingsPage';

const AppContent: React.FC = () => {
  const { activeTab } = useAppStore();

  return (
    <Layout>
      {activeTab === 'today' && <TodayPage />}
      {activeTab === 'ear' && <EarTrainingPage />}
      {activeTab === 'sight' && <SightSingingPage />}
      {activeTab === 'piano' && <PianoLabPage />}
      {activeTab === 'settings' && <ToolsAndSettingsPage />}
    </Layout>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
