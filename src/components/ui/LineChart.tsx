import { type Lang, t, useLang } from './useLang';

export interface ChartPoint {
  x: Date | string;
  y: number;
}

export interface LineChartProps {
  points: ChartPoint[];
  /** optional smoothed / trend series drawn as a thicker line */
  smoothed?: ChartPoint[];
  unit?: string;
  /** decimals on y labels / last value (default 1) */
  decimals?: number;
  /** viewBox height (width is fixed at 320; the SVG scales to its container) */
  height?: number;
  lang?: Lang;
  /** override the auto-generated screen-reader summary */
  ariaLabel?: string;
  className?: string;
}

const W = 320;
const PAD = { l: 38, r: 16, t: 14, b: 26 };

function toDate(x: Date | string): Date {
  if (x instanceof Date) return x;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(x); // "YYYY-MM-DD" = local calendar day
}

/** Dependency-free responsive SVG line chart for weight. Handles empty and single-point data. */
export function LineChart({ points, smoothed, unit = 'kg', decimals = 1, height = 200, lang: langProp, ariaLabel, className }: LineChartProps) {
  const ctxLang = useLang();
  const lang = langProp ?? ctxLang;
  const locale = lang === 'th' ? 'th-TH' : 'en-US';
  const H = height;
  const norm = (arr: ChartPoint[]) => arr.map((p) => ({ d: toDate(p.x), y: p.y })).filter((p) => !isNaN(p.d.getTime()) && Number.isFinite(p.y)).sort((a, b) => a.d.getTime() - b.d.getTime());
  const pts = norm(points);
  const sm = smoothed ? norm(smoothed) : [];
  const fmtDate = (d: Date) => d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const fmtY = (n: number) => n.toFixed(decimals);

  if (pts.length === 0) {
    return (
      <svg className={`line-chart${className ? ` ${className}` : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel ?? t(lang, 'Weight chart: no entries yet', 'กราฟน้ำหนัก: ยังไม่มีข้อมูล')}>
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="16" fill="none" stroke="var(--chart-grid)" strokeDasharray="4 4" />
        <text className="lc-empty" x={W / 2} y={H / 2} textAnchor="middle">{t(lang, 'Your chart starts with your first weigh-in', 'กราฟจะเริ่มเมื่อบันทึกน้ำหนักครั้งแรก')}</text>
      </svg>
    );
  }

  const all = [...pts, ...sm];
  const ys = all.map((p) => p.y);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  const span = Math.max(hi - lo, 1);
  const pad = span * 0.25;
  lo = lo - pad; hi = hi + pad;
  if (hi - lo < 2) { const mid = (hi + lo) / 2; lo = mid - 1; hi = mid + 1; }

  const t0 = pts[0].d.getTime();
  const t1 = pts[pts.length - 1].d.getTime();
  const tSpan = Math.max(t1 - t0, 1);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const X = (d: Date) => (pts.length === 1 ? PAD.l + innerW / 2 : PAD.l + ((d.getTime() - t0) / tSpan) * innerW);
  const Y = (y: number) => PAD.t + (1 - (y - lo) / (hi - lo)) * innerH;
  const path = (arr: typeof pts) => arr.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(' ');

  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const last = pts[pts.length - 1];
  const first = pts[0];
  const labelRight = X(last.d) > W - 60;

  const summary =
    ariaLabel ??
    (pts.length === 1
      ? t(lang, `Weight chart: one entry, ${fmtY(last.y)} ${unit} on ${fmtDate(last.d)}`, `กราฟน้ำหนัก: มี 1 รายการ ${fmtY(last.y)} ${unit} เมื่อ ${fmtDate(last.d)}`)
      : t(
          lang,
          `Weight chart: ${pts.length} entries from ${fmtDate(first.d)} to ${fmtDate(last.d)}. Started at ${fmtY(first.y)} ${unit}, latest ${fmtY(last.y)} ${unit}. Range ${fmtY(Math.min(...pts.map((p) => p.y)))} to ${fmtY(Math.max(...pts.map((p) => p.y)))} ${unit}.`,
          `กราฟน้ำหนัก: ${pts.length} รายการ ตั้งแต่ ${fmtDate(first.d)} ถึง ${fmtDate(last.d)} เริ่มที่ ${fmtY(first.y)} ${unit} ล่าสุด ${fmtY(last.y)} ${unit}`,
        ));

  return (
    <svg className={`line-chart${className ? ` ${className}` : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
      <g aria-hidden="true">
        {ticks.map((v) => (
          <g key={v}>
            <line className="lc-grid" x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} />
            <text x={PAD.l - 6} y={Y(v) + 4} textAnchor="end">{fmtY(v)}</text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} textAnchor="start">{fmtDate(first.d)}</text>
        {pts.length > 1 && <text x={W - PAD.r} y={H - 6} textAnchor="end">{fmtDate(last.d)}</text>}
        {pts.length > 1 && <path className="lc-line" d={path(pts)} />}
        {sm.length > 1 && <path className="lc-smooth" d={path(sm)} />}
        {pts.slice(0, -1).map((p, i) => (
          <circle key={i} className="lc-dot" cx={X(p.d)} cy={Y(p.y)} r="3" />
        ))}
        <circle className="lc-last" cx={X(last.d)} cy={Y(last.y)} r="6" />
        <text className="lc-last-label" x={labelRight ? X(last.d) - 10 : X(last.d) + 10} y={Y(last.y) - 14} textAnchor={labelRight ? 'end' : 'start'}>
          {fmtY(last.y)} {unit}
        </text>
      </g>
    </svg>
  );
}
