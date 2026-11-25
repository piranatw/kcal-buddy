import { ApiFailure, describeApiError } from '../../lib/api';
import type { Lang } from '../ui/useLang';

export type AnalysisErrorKind = 'missing_api_key' | 'rate_limited' | 'network' | 'invalid_response' | 'unauthorized' | 'other';

export interface AnalysisErrorInfo {
  kind: AnalysisErrorKind;
  /** Short heading for the banner */
  title: string;
  /** describeApiError() text (always shown) */
  message: string;
  retryAfterSec?: number;
  /** false when retrying right away cannot help (no key on the server) */
  canRetry: boolean;
}

const TITLES: Record<AnalysisErrorKind, { en: string; th: string }> = {
  missing_api_key: { en: 'AI estimates are not set up yet', th: 'ยังไม่ได้ตั้งค่า AI ประเมินอาหาร' },
  rate_limited: { en: 'AI is busy right now', th: 'ตอนนี้ AI กำลังยุ่ง' },
  network: { en: "Couldn't reach the server", th: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' },
  invalid_response: { en: "I couldn't read the AI's answer", th: 'อ่านคำตอบของ AI ไม่ได้' },
  unauthorized: { en: 'Access token needed', th: 'ต้องใช้รหัสเข้าใช้งาน' },
  other: { en: "The estimate didn't work this time", th: 'ประเมินไม่สำเร็จในครั้งนี้' },
};

export function classifyAnalysisError(e: unknown, lang: Lang = 'en'): AnalysisErrorInfo {
  let kind: AnalysisErrorKind = 'other';
  let retryAfterSec: number | undefined;
  if (e instanceof ApiFailure) {
    if (e.code === 'missing_api_key' || e.code === 'rate_limited' || e.code === 'network' || e.code === 'invalid_response' || e.code === 'unauthorized') kind = e.code;
    retryAfterSec = e.code === 'rate_limited' && e.retryAfterSec && e.retryAfterSec > 0 ? Math.ceil(e.retryAfterSec) : undefined;
  }
  return {
    kind,
    title: TITLES[kind][lang],
    message: describeApiError(e),
    retryAfterSec,
    canRetry: kind !== 'missing_api_key',
  };
}
