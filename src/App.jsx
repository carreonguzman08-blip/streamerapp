/**
 * App.jsx — Root router.
 * Shows AuthScreen if not logged in, otherwise the full app layout with routes.
 */
import { Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import { Scissors } from 'lucide-react';
import { useAuth } from './auth/AuthProvider';
import AuthScreen from './auth/AuthScreen';
import AppLayout from './layout/AppLayout';
import DashboardScreen from './screens/DashboardScreen';
import CalendarScreen from './screens/CalendarScreen';
import AgendaScreen from './screens/AgendaScreen';
import ClipperScreen from './screens/ClipperScreen';
import IdeasScreen from './screens/IdeasScreen';
import GoalsScreen from './screens/GoalsScreen';
import AnalyticsScreen from './screens/AnalyticsScreen';
import SettingsScreen from './screens/SettingsScreen';
import TikTokAnalyticsScreen from './screens/TikTokAnalyticsScreen';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-app flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 rounded-2xl bg-brand-600 flex items-center justify-center animate-pulse">
          <Scissors size={20} className="text-white" strokeWidth={1.75} />
        </div>
        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <AuthScreen />;

  return (
    <>
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: '#1E1E2E',
            color: '#e2e8f0',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: '500',
          },
          success: {
            iconTheme: { primary: '#22c55e', secondary: '#1E1E2E' },
          },
          error: {
            iconTheme: { primary: '#ef4444', secondary: '#1E1E2E' },
          },
        }}
      />
      <AnimatePresence mode="wait">
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardScreen />} />
            <Route path="/calendar" element={<CalendarScreen />} />
            <Route path="/agenda" element={<AgendaScreen />} />
            <Route path="/clipper" element={<ClipperScreen />} />
            <Route path="/ideas" element={<IdeasScreen />} />
            <Route path="/goals" element={<GoalsScreen />} />
            <Route path="/analytics" element={<AnalyticsScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="/tiktok" element={<TikTokAnalyticsScreen />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </AnimatePresence>
    </>
  );
}
