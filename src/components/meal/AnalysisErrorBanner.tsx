import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, t, useLang } from '../ui';
import type { AnalysisErrorInfo } from './analysisErrors';

export interface AnalysisErrorBannerProps {
  error: AnalysisErrorInfo;
  onRetry: () => void;
  onManual: () => void;
  manualLabel?: string;
}

const ICON = { missing_api_key: 'settings', rate_limited: 'refresh', network: 'warning', invalid_response: 'warning', unauthorized: 'settings', other: 'warning' } as const;

/** Error banner with distinct wording per error kind, a retry button (with a countdown when rate limited) and a manual fallback. */
export function AnalysisErrorBanner({ error, onRetry, onManual, manualLabel }: AnalysisErrorBannerProps) {
  const lang = useLang();
  const [left, setLeft] = useState(error.retryAfterSec ?? 0);
  useEffect(() => {
    setLeft(error.retryAfterSec ?? 0);
    if (!error.retryAfterSec) return;
    const id = window.setInterval(() => setLeft((s) => (s <= 1 ? (window.clearInterval(id), 0) : s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [error]);

  return (
    <div className={`banner banner-error analysis-error kind-${error.kind}`} role="alert">
      <Icon name={ICON[error.kind]} size={22} />
      <div className="stack-sm grow">
        <div className="banner-title">{error.title}</div>
        <div>{error.message}</div>
        {error.kind === 'rate_limited' && left > 0 && <div className="bold" aria-live="off">{t(lang, `You can try again in ${left}s.`, `ลองใหม่ได้ใน ${left} วินาที`)}</div>}
        <div className="row row-wrap gap-2 mt-1">
          {error.canRetry && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onRetry} disabled={left > 0}>
              <Icon name="refresh" size={18} />{left > 0 ? t(lang, `Try again (${left}s)`, `ลองอีกครั้ง (${left} วิ)`) : t(lang, 'Try again', 'ลองอีกครั้ง')}
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onManual}>{manualLabel ?? t(lang, 'Add manually instead', 'เพิ่มเองแทน')}</button>
          {error.kind === 'unauthorized' && <Link className="btn btn-ghost btn-sm" to="/settings">{t(lang, 'Open Settings', 'เปิดการตั้งค่า')}</Link>}
        </div>
      </div>
    </div>
  );
}
