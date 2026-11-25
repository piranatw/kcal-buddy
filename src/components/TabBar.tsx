import { NavLink } from 'react-router-dom';
import { Icon, type IconName } from './ui/Icon';
import { t, useLang } from './ui/useLang';

interface Tab { to: string; icon: IconName; en: string; th: string; end?: boolean; fab?: boolean }

const TABS: Tab[] = [
  { to: '/', icon: 'home', en: 'Today', th: 'วันนี้', end: true },
  { to: '/log', icon: 'list', en: 'Log', th: 'บันทึก' },
  { to: '/add', icon: 'plus', en: 'Add', th: 'เพิ่ม', fab: true },
  { to: '/weight', icon: 'scale', en: 'Weight', th: 'น้ำหนัก' },
  { to: '/settings', icon: 'settings', en: 'Settings', th: 'ตั้งค่า' },
];

/** Bottom navigation. NavLink sets aria-current="page" on the active tab. The centre "Add" tab is the prominent FAB. */
export default function TabBar() {
  const lang = useLang();
  return (
    <nav className="tabbar" aria-label={t(lang, 'Main', 'เมนูหลัก')}>
      {TABS.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className={`tabbar-item${tab.fab ? ' tabbar-fab' : ''}`}>
          {tab.fab ? (
            <span className="tabbar-fab-icon"><Icon name={tab.icon} size={28} strokeWidth={2.5} /></span>
          ) : (
            <span className="tabbar-icon"><Icon name={tab.icon} size={24} /></span>
          )}
          <span className="tabbar-label">{t(lang, tab.en, tab.th)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
