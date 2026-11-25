import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import type { AnalyzeMealRequest, MealAnalysis } from '../../shared/api';
import type { AiMeta, MealEntry, MealType, SavedFood } from '../../shared/types';
import { useApp } from '../store/store';
import { api, setAccessToken } from '../lib/api';
import { ImageError, prepareImage, revokePreview, type PreparedImage } from '../lib/image';
import { todayKey } from '../lib/dates';
import { dateKeyOr, timeOfDay } from '../lib/foodLog';
import { mealTypeForNow, MEAL_TYPES } from '../lib/mealType';
import { uid } from '../lib/id';
import { savedToSuggestion, type FoodSuggestion } from '../data/thaiFoods';
import { ConfirmDialog, Field, Icon, Segmented, Sheet, t, useLang, useToast } from '../components/ui';
import { useMascot, Mascot } from '../mascot';
import { analysisToAiMeta, analysisToItems, mergeReestimate, suggestionToItem, withClarification, type DraftItem } from '../components/meal/analysisToItems';
import { classifyAnalysisError, type AnalysisErrorInfo } from '../components/meal/analysisErrors';
import { AnalysisErrorBanner } from '../components/meal/AnalysisErrorBanner';
import { AnalysisSummary, ClarifyCard, EstimateNotice } from '../components/meal/AnalysisPanel';
import { FoodSearch } from '../components/meal/FoodSearch';
import { ItemEditorSheet } from '../components/meal/ItemEditorSheet';
import { ItemRow } from '../components/meal/ItemRow';
import { PrivacyNotice } from '../components/meal/PrivacyNotice';
import { useLeaveGuard } from '../components/meal/useLeaveGuard';
import { buildMeal, draftTotals, LIMITS, planSavedFoodWrites, sourceFor, validateMeal, type ItemErrors } from '../components/meal/mealDraft';
import { fmt0, fmt1, mealTypeLabel } from '../components/meal/mealText';
import '../styles/screens-b.css';

type Step = 'start' | 'photo' | 'review';
type Clar = { question: string; answer: string };

const isMealType = (v: string | null): v is MealType => v === 'breakfast' || v === 'lunch' || v === 'dinner' || v === 'snack';
const nowHHmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Add / edit a meal. Route /add?mode=photo|manual&type=...&date=YYYY-MM-DD&edit=<mealId>&food=<savedFoodId>. */
export default function AddMeal() {
  const { data, actions } = useApp();
  const lang = useLang();
  const toast = useToast();
  const { react, dismiss: dismissMascot } = useMascot();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const today = todayKey();

  // ---- initial draft (captured once so later store changes never reset what the user is typing) ----
  const [init] = useState(() => {
    const editId = params.get('edit');
    const editing = editId ? data.meals.find((m) => m.id === editId) ?? null : null;
    const typeParam = params.get('type');
    const mealType: MealType = editing?.mealType ?? (isMealType(typeParam) ? typeParam : mealTypeForNow());
    const dateRaw = dateKeyOr(params.get('date'), editing?.date ?? today);
    const date = dateRaw > today ? today : dateRaw;
    const time = editing ? timeOfDay(editing.loggedAt) || '12:00' : date === today ? nowHHmm() : '12:00';
    const foodId = params.get('food');
    const food = foodId ? data.savedFoods.find((f) => f.id === foodId) : undefined;
    const items: DraftItem[] = editing
      ? editing.items.map((i) => ({ ...i, servings: i.servings ?? 1, origin: editing.source === 'photo' ? 'ai' : 'manual' }))
      : food ? [suggestionToItem(savedToSuggestion(food))] : [];
    const mode = params.get('mode');
    const step: Step = editing || food || mode === 'manual' ? 'review' : mode === 'photo' ? 'photo' : 'start';
    return { editId, editing, mealType, date, time, items, step, wantsManual: mode === 'manual' && !editing && !food };
  });
  const editing = init.editing;

  // ---- state ----
  const [step, setStep] = useState<Step>(init.step);
  const [mealType, setMealType] = useState<MealType>(init.mealType);
  const [date, setDate] = useState(init.date);
  const [time, setTime] = useState(init.time);
  const [items, setItems] = useState<DraftItem[]>(init.items);
  const [mealNote, setMealNote] = useState(editing?.note ?? '');
  const [saveNew, setSaveNew] = useState(false);
  const [aiMeta, setAiMeta] = useState<AiMeta | undefined>(editing?.ai);
  const [hasAiResult, setHasAiResult] = useState(editing?.source === 'photo');
  const [analysis, setAnalysis] = useState<MealAnalysis | null>(null);
  const [clarifications, setClarifications] = useState<Clar[]>([]);
  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [userNote, setUserNote] = useState('');
  const [ackChecked, setAckChecked] = useState(data.settings.aiNoticeAccepted);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<AnalysisErrorInfo | null>(null);
  const [notFood, setNotFood] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [editorFor, setEditorFor] = useState<DraftItem | 'new' | null>(init.wantsManual ? 'new' : null);
  const [searchOpen, setSearchOpen] = useState(false);

  const reqRef = useRef(0);
  const photoRef = useRef<PreparedImage | null>(null);
  photoRef.current = photo;
  const doneRef = useRef(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [focusTick, setFocusTick] = useState(0);
  const initialSnapshot = useRef<string | null>(null);

  useEffect(() => { setAccessToken(data.settings.accessToken); }, [data.settings.accessToken]);
  // release the in-memory photo and ignore any in-flight analysis when leaving
  useEffect(() => () => { reqRef.current += 1; revokePreview(photoRef.current); }, []);
  useEffect(() => { if (focusTick > 0) reviewHeadingRef.current?.focus({ preventScroll: false }); }, [focusTick]);

  // ---- dirty tracking + leave guard ----
  const snapshot = useMemo(() => JSON.stringify({ mealType, date, time, mealNote, items: items.map(({ origin, savedFoodId, ...i }) => i) }), [mealType, date, time, mealNote, items]);
  if (initialSnapshot.current === null && editing) initialSnapshot.current = snapshot;
  const dirty = !doneRef.current && (editing ? snapshot !== initialSnapshot.current : items.length > 0 || !!photo || analyzing || mealNote.trim().length > 0);
  const guard = useLeaveGuard(dirty);

  const totals = useMemo(() => draftTotals(items), [items]);
  const hasNonAi = items.some((i) => i.origin !== 'ai');
  const photoMeal = hasAiResult || items.some((i) => i.origin === 'ai');
  const hasCatalog = items.some((i) => i.origin === 'catalog');
  const validation = useMemo(() => validateMeal(items, { date, note: mealNote, today }), [items, date, mealNote, today]);

  // ---- photo handling ----
  const discardPhoto = useCallback(() => { revokePreview(photoRef.current); setPhoto(null); }, []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setPhotoError(null); setError(null); setNotFood(null);
    setPreparing(true);
    const my = ++reqRef.current;
    try {
      const prepared = await prepareImage(file);
      if (reqRef.current !== my) { revokePreview(prepared); return; }
      revokePreview(photoRef.current);
      setPhoto(prepared);
      setAnalysis(null); setClarifications([]);
      setItems((cur) => cur.filter((i) => i.origin !== 'ai'));
      setHasAiResult(false); setAiMeta(undefined);
      setStep('photo');
    } catch (e) {
      if (reqRef.current !== my) return;
      setPhotoError(e instanceof ImageError ? e.message : t(lang, "I couldn't open that photo. Please try another one.", 'เปิดรูปนี้ไม่ได้ ลองรูปอื่นดูนะ'));
    } finally {
      if (reqRef.current === my) setPreparing(false);
    }
  }

  function resetPhoto() {
    reqRef.current += 1; // cancels any in-flight analysis
    setAnalyzing(false); setError(null); setNotFood(null);
    discardPhoto(); setAnalysis(null); setClarifications([]); setUserNote('');
    setItems((cur) => cur.filter((i) => i.origin !== 'ai'));
    setHasAiResult(false); setAiMeta(undefined);
    setStep('photo'); // shows the camera / library choice; "Add manually instead" returns to any foods already added
  }

  // ---- analysis ----
  async function runAnalysis(clars: Clar[]) {
    if (!photo) return;
    if (!data.settings.aiNoticeAccepted) {
      if (!ackChecked) return;
      actions.updateSettings({ aiNoticeAccepted: true });
    }
    const my = ++reqRef.current;
    setAnalyzing(true); setError(null); setNotFood(null);
    react('analyzing');
    const req: AnalyzeMealRequest = {
      image: { mimeType: photo.mimeType, dataBase64: photo.dataBase64 },
      language: lang,
      ...(userNote.trim() ? { userNote: userNote.trim().slice(0, 500) } : {}),
      ...(clars.length ? { clarifications: clars } : {}),
    };
    try {
      const res = await api.analyzeMeal(req);
      if (reqRef.current !== my) return; // cancelled / left the screen
      const a = res.analysis;
      setClarifications(clars);
      setAnalysis(a);
      if (!a.isFood) {
        setNotFood(a.reply || '');
        setItems((cur) => cur.filter((i) => i.origin !== 'ai'));
        setHasAiResult(false); setAiMeta(undefined);
        setStep('photo');
        return;
      }
      const fresh = analysisToItems(a);
      setItems((cur) => mergeReestimate(cur, fresh));
      setAiMeta(analysisToAiMeta(res));
      setHasAiResult(true);
      setStep('review');
      setFocusTick((n) => n + 1);
      react('analysis_done');
    } catch (e) {
      if (reqRef.current !== my) return;
      dismissMascot();
      setError(classifyAnalysisError(e, lang));
    } finally {
      if (reqRef.current === my) setAnalyzing(false);
    }
  }

  function cancelAnalysis() {
    reqRef.current += 1;
    dismissMascot();
    setAnalyzing(false);
  }

  function goManual() {
    setError(null); setNotFood(null);
    setStep('review');
    if (items.length === 0) setEditorFor('new');
  }

  // ---- item list actions ----
  const addSuggestion = (s: FoodSuggestion) => {
    setItems((cur) => [...cur, suggestionToItem(s)]);
    setStep('review');
    setSearchOpen(false);
  };
  const updateItem = (id: string, patch: Partial<DraftItem>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const duplicateItem = (id: string) => setItems((cur) => {
    const idx = cur.findIndex((i) => i.id === id);
    if (idx < 0) return cur;
    const copy = { ...cur[idx], id: uid() };
    return [...cur.slice(0, idx + 1), copy, ...cur.slice(idx + 1)];
  });
  const removeItem = (id: string) => setItems((cur) => cur.filter((i) => i.id !== id));

  function saveEditor(values: Omit<DraftItem, 'id' | 'origin' | 'servings'>) {
    if (editorFor === 'new' || editorFor === null) {
      setItems((cur) => [...cur, { id: uid(), servings: 1, origin: 'manual', ...values }]);
      setStep('review');
    } else {
      // user-edited estimates stay estimates (origin unchanged); saved foods keep their link
      updateItem(editorFor.id, values);
    }
    setEditorFor(null);
  }

  // ---- save ----
  function save() {
    if (doneRef.current) return;
    if (validation.errors.length > 0 || Object.keys(validation.itemErrors).length > 0) {
      setShowErrors(true);
      window.setTimeout(() => errorSummaryRef.current?.focus(), 0);
      return;
    }
    const source = editing ? editing.source : sourceFor(items, hasAiResult);
    const meal = buildMeal({ date, time, mealType, items, note: mealNote, source, ai: source === 'photo' ? aiMeta : undefined });
    const writes = planSavedFoodWrites(items, data.savedFoods, saveNew);
    const prevFoods = new Map<string, SavedFood>(data.savedFoods.map((f) => [f.id, f]));
    const createdIds: string[] = [];
    for (const w of writes) {
      if (w.kind === 'bump') actions.upsertSavedFood(w.food);
      else createdIds.push(actions.upsertSavedFood(w.food).id);
    }
    const undoFoods = () => {
      for (const w of writes) if (w.kind === 'bump') { const p = prevFoods.get(w.food.id); if (p) actions.upsertSavedFood(p); }
      for (const id of createdIds) actions.deleteSavedFood(id);
    };

    let undo: () => void;
    if (editing) {
      actions.updateMeal({ ...meal, id: editing.id });
      const prev: MealEntry = editing;
      undo = () => { actions.updateMeal(prev); undoFoods(); };
    } else {
      const saved = actions.addMeal(meal);
      undo = () => { actions.deleteMeal(saved.id); undoFoods(); };
    }
    doneRef.current = true;
    discardPhoto();
    react('meal_logged');
    toast.show(editing ? t(lang, 'Meal updated', 'อัปเดตมื้ออาหารแล้ว') : t(lang, 'Meal saved', 'บันทึกมื้ออาหารแล้ว'), {
      kind: 'success', duration: 6000, action: { label: t(lang, 'Undo', 'เลิกทำ'), onClick: undo },
    });
    navigate(editing ? `/log?date=${meal.date}` : '/');
  }

  // ---- render helpers ----
  const mealTypeOptions = MEAL_TYPES.map((m) => ({ value: m.value, label: lang === 'th' ? m.th : m.en }));
  const title = editing ? t(lang, 'Edit meal', 'แก้ไขมื้ออาหาร') : t(lang, 'Add meal', 'เพิ่มมื้ออาหาร');
  const backTo = () => guard.requestLeave(window.history.state?.idx > 0 ? -1 : editing ? `/log?date=${editing.date}` : '/');

  if (init.editId && !editing) {
    return (
      <div className="page">
        <header className="page-header"><h1>{title}</h1></header>
        <div className="empty-state card">
          <Mascot expression="thinking" size={88} />
          <h2>{t(lang, "I can't find that meal", 'ไม่พบมื้ออาหารนี้')}</h2>
          <p>{t(lang, 'It may have been deleted already.', 'อาจถูกลบไปแล้ว')}</p>
          <Link to="/log" className="btn btn-primary">{t(lang, 'Back to my log', 'กลับไปที่บันทึก')}</Link>
        </div>
      </div>
    );
  }

  const needsAck = !data.settings.aiNoticeAccepted;
  const reviewHeading = photoMeal ? t(lang, 'Check your estimate', 'ตรวจสอบค่าประมาณ') : editing ? t(lang, 'Edit your meal', 'แก้ไขมื้อของคุณ') : t(lang, 'Your meal', 'มื้อของคุณ');

  return (
    <div className="page add-meal">
      <header className="page-header">
        <button type="button" className="icon-btn" onClick={backTo} aria-label={t(lang, 'Back', 'ย้อนกลับ')}><Icon name="chevron-left" /></button>
        <h1>{title}</h1>
      </header>

      {/* hidden file inputs: camera + library */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={libraryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />

      {step !== 'review' && (
        <Segmented label={t(lang, 'Meal type', 'ประเภทมื้อ')} options={mealTypeOptions} value={mealType} onChange={setMealType} name="meal-type-top" />
      )}

      {/* ===== STEP: start ===== */}
      {step === 'start' && (
        <>
          <div className="stack">
            <button type="button" className="option-card" onClick={() => cameraRef.current?.click()} disabled={preparing}>
              <span className="option-card-icon"><Icon name="camera" size={30} /></span>
              <span className="grow">
                <span className="option-card-title">{t(lang, 'Take a photo', 'ถ่ายรูปอาหาร')}</span>
                <span className="option-card-sub">{t(lang, 'Get a rough estimate you can edit', 'รับค่าประมาณที่แก้ไขได้')}</span>
              </span>
            </button>
            <button type="button" className="btn btn-secondary btn-block" onClick={() => libraryRef.current?.click()} disabled={preparing}>
              <Icon name="image" size={20} />{t(lang, 'Choose a photo from my library', 'เลือกรูปจากคลังภาพ')}
            </button>
            <button type="button" className="option-card" onClick={() => { setStep('review'); setEditorFor('new'); }}>
              <span className="option-card-icon"><Icon name="edit" size={30} /></span>
              <span className="grow">
                <span className="option-card-title">{t(lang, 'Add manually', 'เพิ่มเอง')}</span>
                <span className="option-card-sub">{t(lang, 'Type the food and numbers yourself', 'กรอกชื่ออาหารและตัวเลขเอง')}</span>
              </span>
            </button>
          </div>
          <div aria-live="polite">
            {preparing && <div className="banner banner-info" role="status"><Icon name="refresh" size={20} />{t(lang, 'Getting your photo ready…', 'กำลังเตรียมรูป…')}</div>}
            {photoError && <div className="banner banner-error" role="alert"><Icon name="warning" size={20} />{photoError}</div>}
          </div>
          <div className="divider" role="presentation" />
          <section aria-labelledby="quick-add-h" className="stack">
            <h2 id="quick-add-h" className="text-md">{t(lang, 'Quick add', 'เพิ่มด่วน')}</h2>
            <FoodSearch savedFoods={data.savedFoods} onPick={addSuggestion} />
          </section>
        </>
      )}

      {/* ===== STEP: photo (before / during analysis) ===== */}
      {step === 'photo' && (
        <section className="stack" aria-label={t(lang, 'Photo estimate', 'ประเมินจากรูป')}>
          {!photo ? (
            <div className="stack">
              <p className="muted">{t(lang, 'Choose how to add your meal photo.', 'เลือกวิธีเพิ่มรูปอาหาร')}</p>
              <div className="grid-2">
                <button type="button" className="btn btn-secondary" onClick={() => cameraRef.current?.click()} disabled={preparing}><Icon name="camera" size={20} />{t(lang, 'Camera', 'กล้อง')}</button>
                <button type="button" className="btn btn-secondary" onClick={() => libraryRef.current?.click()} disabled={preparing}><Icon name="image" size={20} />{t(lang, 'Library', 'คลังภาพ')}</button>
              </div>
              <button type="button" className="btn btn-ghost" onClick={goManual}>{t(lang, 'Add manually instead', 'เพิ่มเองแทน')}</button>
              <div aria-live="polite">
                {preparing && <div className="banner banner-info" role="status"><Icon name="refresh" size={20} />{t(lang, 'Getting your photo ready…', 'กำลังเตรียมรูป…')}</div>}
                {photoError && <div className="banner banner-error" role="alert"><Icon name="warning" size={20} />{photoError}</div>}
              </div>
            </div>
          ) : (
            <>
              <figure className="photo-frame"><img src={photo.previewUrl} alt={t(lang, 'The photo of your meal', 'รูปอาหารของคุณ')} /></figure>
              <p className="text-sm muted center">{t(lang, "Your photo isn't saved, but it is sent to Google Gemini for the estimate.", 'ระบบไม่บันทึกรูปของคุณ แต่จะส่งรูปไปให้ Google Gemini ประเมิน')}</p>

              {needsAck && <PrivacyNotice checked={ackChecked} onChange={setAckChecked} />}

              <div className="field">
                <label htmlFor="ai-note">{t(lang, 'Anything I should know? (optional)', 'มีอะไรที่ควรรู้ไหม (ไม่บังคับ)')}</label>
                <textarea id="ai-note" value={userNote} onChange={(e) => setUserNote(e.target.value)} maxLength={500} rows={2} disabled={analyzing}
                  placeholder={t(lang, 'e.g. no sugar, half portion, no rice', 'เช่น ไม่ใส่น้ำตาล กินครึ่งเดียว ไม่เอาข้าว')} />
              </div>

              <div aria-live="polite" aria-busy={analyzing}>
                {analyzing && (
                  <div className="card card-tint analyzing-card" role="status">
                    <Mascot expression="thinking" size={72} />
                    <div className="stack-sm grow">
                      <strong>{t(lang, 'Looking at your meal…', 'กำลังดูอาหารของคุณ…')}</strong>
                      <span className="skeleton skeleton-line" /><span className="skeleton skeleton-line" style={{ width: '70%' }} />
                      <span className="text-sm muted">{t(lang, 'This can take up to a minute.', 'อาจใช้เวลาไม่เกินหนึ่งนาที')}</span>
                    </div>
                  </div>
                )}
                {notFood !== null && !analyzing && (
                  <div className="banner banner-info" role="status">
                    <Icon name="info" size={22} />
                    <div className="stack-sm grow">
                      <div className="banner-title">{t(lang, "I couldn't spot any food in that photo", 'ฉันไม่เห็นอาหารในรูปนี้')}</div>
                      <div>{notFood || t(lang, "That's okay! Try another photo, or add the meal yourself.", 'ไม่เป็นไร! ลองรูปอื่น หรือเพิ่มมื้อนี้เองก็ได้')}</div>
                    </div>
                  </div>
                )}
              </div>
              {error && <AnalysisErrorBanner error={error} onRetry={() => void runAnalysis(clarifications)} onManual={goManual} />}

              <div className="stack-sm">
                {analyzing ? (
                  <button type="button" className="btn btn-secondary btn-block" onClick={cancelAnalysis}>{t(lang, 'Cancel', 'ยกเลิก')}</button>
                ) : (
                  <button type="button" className="btn btn-primary btn-block" onClick={() => void runAnalysis(clarifications)} disabled={needsAck && !ackChecked}>
                    <Icon name="sparkles" size={20} />{error || notFood !== null ? t(lang, 'Estimate again', 'ประเมินอีกครั้ง') : t(lang, 'Estimate with AI', 'ประเมินด้วย AI')}
                  </button>
                )}
                {needsAck && !ackChecked && <p className="text-sm muted center">{t(lang, 'Tick the box above to continue.', 'ติ๊กช่องด้านบนเพื่อไปต่อ')}</p>}
                <div className="grid-2">
                  <button type="button" className="btn btn-ghost" onClick={resetPhoto} disabled={analyzing}>{t(lang, 'Different photo', 'เปลี่ยนรูป')}</button>
                  <button type="button" className="btn btn-ghost" onClick={goManual} disabled={analyzing}>{t(lang, 'Add manually', 'เพิ่มเอง')}</button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ===== STEP: review / editor ===== */}
      {step === 'review' && (
        <section className="stack-lg" aria-labelledby="review-h">
          <div className="stack">
            <div className="row-between row-wrap">
              <h2 id="review-h" ref={reviewHeadingRef} tabIndex={-1}>{reviewHeading}</h2>
              {photoMeal && <EstimateNotice />}
            </div>

            {photo && (
              <div className="review-photo">
                <img src={photo.previewUrl} alt={t(lang, 'The photo of your meal', 'รูปอาหารของคุณ')} />
                <span className="text-sm muted">{t(lang, "Not saved. It's only used for this estimate.", 'ไม่ถูกบันทึก ใช้เพื่อประเมินครั้งนี้เท่านั้น')}</span>
              </div>
            )}

            {error && (
              <AnalysisErrorBanner error={error} onRetry={() => void runAnalysis(clarifications)} onManual={() => setError(null)} manualLabel={t(lang, 'Keep what I have', 'ใช้ตามที่มี')} />
            )}
            <div aria-live="polite" aria-busy={analyzing}>
              {analyzing && <div className="banner banner-info" role="status"><Icon name="refresh" size={20} />{t(lang, 'Re-estimating…', 'กำลังประเมินใหม่…')}<button type="button" className="btn btn-ghost btn-sm" onClick={cancelAnalysis}>{t(lang, 'Cancel', 'ยกเลิก')}</button></div>}
            </div>

            {photoMeal && (aiMeta || analysis) && (
              <AnalysisSummary
                reply={(analysis?.reply ?? aiMeta?.reply) || ''}
                assumptions={analysis?.assumptions ?? aiMeta?.assumptions ?? []}
                uncertaintyLevel={analysis?.uncertainty.level ?? aiMeta?.uncertaintyLevel ?? 'medium'}
                uncertaintyNotes={analysis?.uncertainty.notes ?? aiMeta?.uncertaintyNotes ?? []}
              />
            )}

            {analysis?.clarifyingQuestion && photo && (
              <ClarifyCard
                key={analysis.clarifyingQuestion}
                question={analysis.clarifyingQuestion}
                busy={analyzing}
                onSubmit={(answer) => void runAnalysis(withClarification(clarifications, analysis.clarifyingQuestion!, answer))}
              />
            )}
          </div>

          {/* items */}
          <div className="stack" aria-label={t(lang, 'Foods in this meal', 'อาหารในมื้อนี้')}>
            {showErrors && (validation.errors.length > 0 || Object.keys(validation.itemErrors).length > 0) && (
              <div ref={errorSummaryRef} tabIndex={-1} className="banner banner-error" role="alert">
                <Icon name="warning" size={20} />
                <div>
                  <div className="banner-title">{t(lang, "Almost there. A couple of things to check:", 'ใกล้เสร็จแล้ว มีสองสามอย่างที่ต้องเช็ก:')}</div>
                  <ul className="bullet-list">
                    {validation.errors.includes('no_items') && <li>{t(lang, 'Add at least one food.', 'เพิ่มอาหารอย่างน้อยหนึ่งอย่าง')}</li>}
                    {validation.errors.includes('bad_date') && <li>{t(lang, 'Pick a valid date.', 'เลือกวันที่ให้ถูกต้อง')}</li>}
                    {validation.errors.includes('future_date') && <li>{t(lang, "The date can't be in the future.", 'วันที่ต้องไม่เป็นอนาคต')}</li>}
                    {validation.errors.includes('note_too_long') && <li>{t(lang, `The note is too long (max ${LIMITS.noteMax} characters).`, `โน้ตยาวเกินไป (สูงสุด ${LIMITS.noteMax} ตัวอักษร)`)}</li>}
                    {Object.keys(validation.itemErrors).length > 0 && <li>{t(lang, 'Some foods have numbers to fix. Tap edit on the highlighted ones.', 'มีอาหารบางรายการที่ต้องแก้ตัวเลข แตะแก้ไขที่รายการที่เน้นไว้')}</li>}
                  </ul>
                </div>
              </div>
            )}
            {items.length === 0 ? (
              <div className="empty-state card card-flat">
                <p>{t(lang, 'No foods yet. Add one to get started.', 'ยังไม่มีอาหาร เพิ่มสักอย่างเพื่อเริ่มต้น')}</p>
              </div>
            ) : (
              <ul className="list meal-items">
                {items.map((i) => (
                  <ItemRow
                    key={i.id}
                    item={i}
                    errors={showErrors ? (validation.itemErrors[i.id] as ItemErrors | undefined) : undefined}
                    onServings={(v) => updateItem(i.id, { servings: v })}
                    onEdit={() => setEditorFor(i)}
                    onDuplicate={() => duplicateItem(i.id)}
                    onRemove={() => removeItem(i.id)}
                  />
                ))}
              </ul>
            )}
            <div className="grid-2">
              <button type="button" className="btn btn-secondary" onClick={() => setSearchOpen(true)}><Icon name="plus" size={20} />{t(lang, 'Add item', 'เพิ่มรายการ')}</button>
              {photo && !analyzing ? (
                <button type="button" className="btn btn-ghost" onClick={resetPhoto}><Icon name="camera" size={20} />{t(lang, 'New photo', 'รูปใหม่')}</button>
              ) : <span />}
            </div>
          </div>

          {/* totals */}
          <section className="card totals-card" aria-label={t(lang, 'Meal totals', 'สรุปรวมมื้อนี้')}>
            <div className="row-between row-wrap">
              <div className="stat stat-lg">
                <span className="stat-label">{t(lang, 'Total', 'รวม')}</span>
                <span className="stat-value" aria-live="polite">{fmt0(totals.kcal)}<small>kcal</small></span>
              </div>
              {photoMeal ? <span className="badge badge-estimate">{t(lang, 'Estimate', 'ประมาณการ')}</span> : hasCatalog ? <span className="badge">{t(lang, 'approx.', 'โดยประมาณ')}</span> : null}
            </div>
            <div className="stat-row mt-3">
              <div className="stat"><span className="stat-value">{fmt1(totals.proteinG)}<small>g</small></span><span className="stat-label">{t(lang, 'Protein', 'โปรตีน')}</span></div>
              <div className="stat"><span className="stat-value">{fmt1(totals.carbsG)}<small>g</small></span><span className="stat-label">{t(lang, 'Carbs', 'คาร์บ')}</span></div>
              <div className="stat"><span className="stat-value">{fmt1(totals.fatG)}<small>g</small></span><span className="stat-label">{t(lang, 'Fat', 'ไขมัน')}</span></div>
            </div>
            {(photoMeal || hasCatalog) && <p className="text-sm muted mt-3">{t(lang, 'These are rough numbers. Nothing here is exact, so edit what looks off.', 'ตัวเลขเหล่านี้เป็นค่าประมาณ ไม่ใช่ค่าที่แน่นอน แก้ตรงที่ดูไม่ถูกได้เลย')}</p>}
          </section>

          {/* details */}
          <section className="stack" aria-label={t(lang, 'Meal details', 'รายละเอียดมื้อ')}>
            <Segmented label={t(lang, 'Meal type', 'ประเภทมื้อ')} options={mealTypeOptions} value={mealType} onChange={setMealType} name="meal-type-review" />
            <div className="grid-2">
              <Field label={t(lang, 'Date', 'วันที่')} error={showErrors && validation.errors.includes('bad_date') ? t(lang, 'Pick a valid date.', 'เลือกวันที่ให้ถูกต้อง') : showErrors && validation.errors.includes('future_date') ? t(lang, "Can't be in the future.", 'ต้องไม่เป็นอนาคต') : undefined}>
                <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={t(lang, 'Time', 'เวลา')}>
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
            </div>
            <Field label={t(lang, 'Note (optional)', 'โน้ต (ไม่บังคับ)')} error={mealNote.length > LIMITS.noteMax ? t(lang, `Too long (max ${LIMITS.noteMax}).`, `ยาวเกินไป (สูงสุด ${LIMITS.noteMax})`) : undefined}>
              <textarea value={mealNote} onChange={(e) => setMealNote(e.target.value)} rows={2} placeholder={t(lang, 'e.g. ate out with friends', 'เช่น ไปกินข้าวกับเพื่อน')} />
            </Field>
            {hasNonAi && (
              <label className="checkbox-row">
                <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                <span>{t(lang, 'Save to my foods for quick adding', 'บันทึกเป็นอาหารของฉันเพื่อเพิ่มด่วนครั้งหน้า')}</span>
              </label>
            )}
          </section>

          <div className="sticky-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={analyzing}>
              <Icon name="check" size={20} />{editing ? t(lang, 'Save changes', 'บันทึกการแก้ไข') : t(lang, 'Save meal', 'บันทึกมื้อ')}
              {items.length > 0 && <span className="muted-on-primary">· {fmt0(totals.kcal)} kcal · {mealTypeLabel(lang, mealType)}</span>}
            </button>
          </div>
        </section>
      )}

      {/* sheets & dialogs */}
      {editorFor !== null && (
        <ItemEditorSheet
          key={editorFor === 'new' ? 'new' : editorFor.id}
          initial={editorFor === 'new' ? null : editorFor}
          approximate={editorFor !== 'new' && (editorFor.origin === 'ai' || editorFor.origin === 'catalog')}
          onSave={saveEditor}
          onClose={() => setEditorFor(null)}
        />
      )}
      <Sheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title={t(lang, 'Add a food', 'เพิ่มอาหาร')}
        footer={<button type="button" className="btn btn-secondary" onClick={() => { setSearchOpen(false); setEditorFor('new'); }}>{t(lang, 'Add manually', 'เพิ่มเอง')}</button>}
      >
        <FoodSearch savedFoods={data.savedFoods} onPick={addSuggestion} autoFocus />
      </Sheet>
      <ConfirmDialog
        open={guard.leaveOpen}
        title={t(lang, 'Leave without saving?', 'ออกโดยไม่บันทึก?')}
        message={t(lang, "This meal hasn't been saved yet. If you leave, what you entered here will be lost.", 'มื้อนี้ยังไม่ได้บันทึก ถ้าออกตอนนี้ สิ่งที่กรอกไว้จะหายไป')}
        confirmLabel={t(lang, 'Leave', 'ออก')}
        cancelLabel={t(lang, 'Keep editing', 'แก้ไขต่อ')}
        danger
        onConfirm={guard.leave}
        onCancel={guard.stay}
      />
    </div>
  );
}
