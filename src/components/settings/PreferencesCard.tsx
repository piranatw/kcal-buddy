import { Segmented } from '../ui/Field';
import { t, useLang, type Lang } from '../ui/useLang';
import { useApp } from '../../store/store';

export default function PreferencesCard() {
  const { data, actions } = useApp();
  const lang = useLang();
  return (
    <section className="card stack settings-section" aria-labelledby="prefs-title" id="preferences">
      <h2 id="prefs-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'Preferences', 'การตั้งค่าทั่วไป')}</h2>
      <div className="field">
        <span className="field-label">{t(lang, 'Language', 'ภาษา')}</span>
        <Segmented<Lang>
          label={t(lang, 'Language', 'ภาษา')}
          name="set-lang"
          value={data.settings.language}
          onChange={(v) => actions.updateSettings({ language: v })}
          options={[{ value: 'en', label: 'English' }, { value: 'th', label: 'ไทย' }]}
        />
      </div>
      <label className="checkbox-row">
        <input type="checkbox" checked={data.settings.mascotEnabled} onChange={(e) => actions.updateSettings({ mascotEnabled: e.target.checked })} />
        <span>{t(lang, 'Show my buddy', 'แสดงเพื่อนคู่ใจ')}</span>
      </label>
    </section>
  );
}
