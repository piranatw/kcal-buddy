import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './store/store';
import TabBar from './components/TabBar';
import Onboarding from './screens/Onboarding';
import Today from './screens/Today';
import AddMeal from './screens/AddMeal';
import FoodLog from './screens/FoodLog';
import Weight from './screens/Weight';
import SettingsScreen from './screens/Settings';

/** Routes: /onboarding, / (Today), /add, /log, /weight, /settings. Until a profile exists everything redirects to onboarding. */
export default function App() {
  const { data } = useApp();
  const hasProfile = !!data.profile;
  const { pathname, search } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname, search]);
  useEffect(() => { document.documentElement.lang = data.settings.language; }, [data.settings.language]);
  if (!hasProfile) {
    return (
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    );
  }
  return (
    <div className="app-shell">
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/add" element={<AddMeal />} />
          <Route path="/log" element={<FoodLog />} />
          <Route path="/weight" element={<Weight />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="/onboarding" element={<Onboarding />} />{/* re-used to update details */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <TabBar />
    </div>
  );
}
