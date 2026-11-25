import { useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { t, useLang } from '../ui/useLang';
import { disablePush } from '../../lib/push';
import { todayKey } from '../../lib/dates';
import { useApp } from '../../store/store';
import { backupFileName, inspectBackup, type BackupProblem, type BackupSummary } from './backup';

const LAST_EXPORT_KEY = 'kcal-buddy:last-export';
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function readLastExport(): string | null {
  try { return localStorage.getItem(LAST_EXPORT_KEY); } catch { return null; }
}

/** Hands the file to the user: iOS share sheet (Save to Files) when available, otherwise a download link. */
async function deliverFile(name: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isIOS() && typeof File !== 'undefined' && navigator.canShare) {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return 'shared'; }
      catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelled'; /* otherwise fall back to a download */ }
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}

/** Export, import and reset, with the plain-language note that data lives only on this device. */
export default function DataCard() {
  const { data, actions } = useApp();
  const lang = useLang();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ text: string; summary: BackupSummary } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [lastExport, setLastExport] = useState<string | null>(readLastExport);

  async function doExport() {
    const name = backupFileName(todayKey());
    const result = await deliverFile(name, actions.exportJson());
    if (result === 'cancelled') return;
    const stamp = new Date().toISOString();
    try { localStorage.setItem(LAST_EXPORT_KEY, stamp); } catch { /* ignore */ }
    setLastExport(stamp);
    toast.show(result === 'shared' ? t(lang, 'Backup ready. Choose where to save it.', 'พร้อมแล้ว เลือกที่เก็บไฟล์สำรองได้เลย') : t(lang, 'Backup downloaded.', 'ดาวน์โหลดไฟล์สำรองแล้ว'), { kind: 'success' });
  }

  const problemText = (p: BackupProblem) =>
    p === 'unreadable' ? t(lang, "That file couldn't be read as JSON.", 'อ่านไฟล์นี้เป็น JSON ไม่ได้')
      : p === 'wrong-format' ? t(lang, "That doesn't look like a Kcal Buddy backup.", 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Kcal Buddy')
        : t(lang, 'That backup file looks damaged, so nothing was changed.', 'ไฟล์สำรองนี้ดูเสียหาย จึงยังไม่มีอะไรเปลี่ยนแปลง');

  async function onFile(file: File | undefined) {
    setImportError(null);
    if (!file) return;
    let text = '';
    try { text = await file.text(); } catch { setImportError(problemText('unreadable')); return; }
    const res = inspectBackup(text);
    if (!res.ok) { setImportError(problemText(res.problem)); return; }
    setPending({ text, summary: res.summary });
  }

  function confirmImport() {
    if (!pending) return;
    const res = actions.importJson(pending.text);
    setPending(null);
    if (res.ok) toast.show(t(lang, 'Backup restored.', 'กู้คืนข้อมูลแล้ว'), { kind: 'success' });
    else setImportError(res.error ?? problemText('damaged'));
  }

  async function confirmReset() {
    setResetOpen(false);
    try { await disablePush(); } finally { actions.resetAll(); }
  }

  const s = pending?.summary;
  const importMessage = s
    ? t(lang,
      `This backup has ${s.meals} meals, ${s.weights} weigh-ins, ${s.savedFoods} saved foods${s.hasProfile ? ' and a profile' : ''}. Importing replaces everything now on this device (${data.meals.length} meals, ${data.weights.length} weigh-ins, ${data.savedFoods.length} saved foods). Export first if you are not sure.`,
      `ไฟล์สำรองนี้มี ${s.meals} มื้อ ${s.weights} น้ำหนัก ${s.savedFoods} อาหารที่บันทึกไว้${s.hasProfile ? ' และโปรไฟล์' : ''} การนำเข้าจะแทนที่ข้อมูลทั้งหมดในเครื่องนี้ (${data.meals.length} มื้อ ${data.weights.length} น้ำหนัก ${data.savedFoods.length} อาหาร) ส่งออกสำรองก่อนถ้าไม่แน่ใจ`)
    : '';

  return (
    <section className="card stack settings-section" aria-labelledby="data-title" id="data">
      <h2 id="data-title" className="card-title" style={{ marginBottom: 0 }}>{t(lang, 'Your data', 'ข้อมูลของคุณ')}</h2>

      <div className="banner banner-warn">
        <Icon name="info" size={20} />
        <div>
          <div className="banner-title">{t(lang, 'Stored on this device only', 'เก็บไว้ในเครื่องนี้เท่านั้น')}</div>
          {t(lang,
            'Your meals, weights and profile live in this browser. They are lost if Safari data is cleared or the app is removed, so export a backup now and then.',
            'มื้ออาหาร น้ำหนัก และโปรไฟล์ของคุณอยู่ในเบราว์เซอร์นี้ จะหายถ้าล้างข้อมูล Safari หรือลบแอป จึงควรส่งออกไฟล์สำรองเป็นระยะ')}
        </div>
      </div>

      <div className="stack-sm">
        <button type="button" className="btn btn-secondary btn-block" onClick={doExport}>
          <Icon name="download" size={20} />
          {t(lang, 'Export backup (JSON)', 'ส่งออกไฟล์สำรอง (JSON)')}
        </button>
        <p className="text-sm muted">
          {lastExport
            ? t(lang, `Last backup: ${new Date(lastExport).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, `สำรองล่าสุด: ${new Date(lastExport).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}`)
            : t(lang, 'No backup yet.', 'ยังไม่เคยสำรอง')}
        </p>
      </div>

      <div className="stack-sm">
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }}
        />
        <button type="button" className="btn btn-secondary btn-block" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={20} />
          {t(lang, 'Import backup', 'นำเข้าไฟล์สำรอง')}
        </button>
        <div role="alert">
          {importError && <div className="field-error"><Icon name="warning" size={16} />{importError}</div>}
        </div>
      </div>

      <hr />
      <div className="stack-sm">
        <h3>{t(lang, 'Danger zone', 'โซนอันตราย')}</h3>
        <button type="button" className="btn btn-danger btn-ghost btn-block" onClick={() => setResetOpen(true)}>
          <Icon name="trash" size={20} />
          {t(lang, 'Reset all data', 'ล้างข้อมูลทั้งหมด')}
        </button>
      </div>

      <ConfirmDialog
        open={!!pending}
        title={t(lang, 'Replace your data with this backup?', 'แทนที่ข้อมูลด้วยไฟล์สำรองนี้?')}
        message={importMessage}
        confirmLabel={t(lang, 'Replace my data', 'แทนที่ข้อมูล')}
        danger
        onConfirm={confirmImport}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        open={resetOpen}
        title={t(lang, 'Erase everything?', 'ลบทุกอย่างเลยไหม')}
        message={t(lang,
          `This deletes your profile, ${data.meals.length} meals, ${data.weights.length} weigh-ins and saved foods from this device. It can't be undone. Export a backup first if you might want them back.`,
          `จะลบโปรไฟล์ ${data.meals.length} มื้อ ${data.weights.length} น้ำหนัก และอาหารที่บันทึกไว้ออกจากเครื่องนี้ ย้อนกลับไม่ได้ ถ้าอาจอยากได้คืน ให้ส่งออกไฟล์สำรองก่อน`)}
        confirmLabel={t(lang, 'Yes, erase everything', 'ใช่ ลบทั้งหมด')}
        danger
        onConfirm={() => { void confirmReset(); }}
        onCancel={() => setResetOpen(false)}
      />
    </section>
  );
}
