import { useEffect } from 'react';
import { t, useLang } from '../components/ui';
import AboutCard from '../components/settings/AboutCard';
import AiServerCard from '../components/settings/AiServerCard';
import DataCard from '../components/settings/DataCard';
import PreferencesCard from '../components/settings/PreferencesCard';
import ProfileCard from '../components/settings/ProfileCard';
import RemindersCard from '../components/settings/RemindersCard';
import { useServerStatus } from '../components/settings/useServerStatus';
import { setAccessToken } from '../lib/api';
import '../lib/applyAccessToken';
import { useApp } from '../store/store';
import '../styles/screens-a.css';

export default function Settings() {
  const { data } = useApp();
  const lang = useLang();
  const token = data.settings.accessToken;

  // Keep the API client in sync with the stored token (declared before the status fetch so the token is set first).
  useEffect(() => { setAccessToken(token); }, [token]);
  const status = useServerStatus();

  return (
    <div className="page">
      <header className="page-header">
        <h1>{t(lang, 'Settings', 'ตั้งค่า')}</h1>
      </header>
      <ProfileCard />
      <RemindersCard status={status} />
      <AiServerCard status={status} />
      <PreferencesCard />
      <DataCard />
      <AboutCard />
    </div>
  );
}
