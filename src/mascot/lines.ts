import type { MascotEvent, MascotExpression } from './types';

export type Lang = 'en' | 'th';

export interface Line { text: string; expression: MascotExpression }
type Bank = Record<Lang, Line[]>;

const L = (expression: MascotExpression, en: string, th: string) => ({ expression, en, th });
function bank(rows: ReturnType<typeof L>[]): Bank {
  return { en: rows.map((r) => ({ text: r.en, expression: r.expression })), th: rows.map((r) => ({ text: r.th, expression: r.expression })) };
}

/*
 * Supportive copy only. Never mention being "behind", "over", failing, cheating, or judge any food or weigh-in.
 * Keep EN and TH rows aligned (same index = same meaning).
 */
export const LINES: Record<Exclude<MascotEvent, 'greeting'>, Bank> = {
  meal_logged: bank([
    L('eating', 'Yum, saved! Thanks for logging.', 'บันทึกเรียบร้อย! ขอบคุณที่จดนะ'),
    L('happy', 'Logged! Every entry helps you see the bigger picture.', 'จดแล้ว! ทุกมื้อช่วยให้เห็นภาพรวมนะ'),
    L('eating', 'Got it! Enjoy your food.', 'รับทราบ! กินให้อร่อยนะ'),
    L('cheer', 'Nice one, noted!', 'เก่งมาก จดไว้แล้ว'),
    L('happy', 'Saved. Thanks for taking a moment for this.', 'บันทึกแล้ว ขอบคุณที่สละเวลานะ'),
  ]),
  weight_logged: bank([
    L('happy', 'Thanks for the weigh-in! One number is just one moment.', 'ขอบคุณที่ชั่งนะ ตัวเลขเดียวคือแค่ช่วงเวลาหนึ่งเท่านั้น'),
    L('proud', 'Logged! Weight shifts day to day, and that is totally normal.', 'บันทึกแล้ว น้ำหนักขึ้นลงได้ทุกวัน เป็นเรื่องปกติเลย'),
    L('happy', 'Saved. The long-term trend is what counts.', 'จดแล้ว สิ่งสำคัญคือแนวโน้มระยะยาวนะ'),
    L('love', 'Got it! Thanks for checking in with yourself.', 'รับทราบ! ขอบคุณที่ใส่ใจตัวเองนะ'),
  ]),
  goal_hit_streak: bank([
    L('cheer', 'Look at you, showing up day after day!', 'ดูสิ มาต่อเนื่องทุกวันเลย!'),
    L('proud', 'A little streak! Consistency looks great on you.', 'สตรีคเล็กๆ แล้วนะ ความสม่ำเสมอดูดีมากเลย'),
    L('love', 'Day after day, you keep going. So proud of you!', 'ทำต่อเนื่องทุกวัน ภูมิใจมากเลยนะ!'),
  ]),
  welcome_back: bank([
    L('wave', 'Welcome back! So good to see you.', 'ยินดีต้อนรับกลับมา! ดีใจที่เจอกันอีกนะ'),
    L('love', 'Hi again! No rush, we can start right where you are.', 'สวัสดีอีกครั้ง ไม่ต้องรีบ เริ่มจากตรงนี้ได้เลย'),
    L('happy', 'Life gets busy. Ready whenever you are!', 'ชีวิตก็ยุ่งได้เป็นธรรมดา พร้อมเมื่อไหร่ก็บอกนะ'),
  ]),
  analyzing: bank([
    L('thinking', 'Let me take a look at your meal...', 'ขอดูอาหารมื้อนี้หน่อยนะ...'),
    L('thinking', "Hmm, what's on the plate? Checking it out!", 'อืม มีอะไรในจานบ้างนะ ขอดูใกล้ๆ'),
    L('thinking', 'Looking closely. This is a rough estimate, so you can edit it.', 'กำลังดูอยู่ เป็นแค่การประมาณ แก้ไขได้เสมอนะ'),
  ]),
  analysis_done: bank([
    L('happy', 'Done! Take a look, and change anything that seems off.', 'เสร็จแล้ว! ลองดู แล้วแก้ตรงไหนก็ได้นะ'),
    L('cheer', "All set! It's just a guess, so tweak it freely.", 'เรียบร้อย! เป็นแค่การคาดเดา ปรับได้เต็มที่เลย'),
    L('surprised', 'Ta-da! Check the details and edit as you like.', 'ได้แล้ว! ตรวจรายละเอียดแล้วแก้ได้ตามใจเลย'),
  ]),
  idle: bank([
    L('happy', "I'm here if you need me.", 'อยู่ตรงนี้นะ ถ้าต้องการอะไรเรียกได้เลย'),
    L('happy', 'Water break? A sip is always nice.', 'พักดื่มน้ำสักหน่อยไหม'),
    L('thinking', 'Psst... a little stretch could feel nice!', 'ยืดเส้นยืดสายสักนิดก็ดีนะ'),
    L('sleepy', 'No pressure. I am just hanging out.', 'ไม่ต้องรีบ แค่อยู่เป็นเพื่อนเฉยๆ'),
  ]),
};

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

/** Greetings: generic ones plus time-of-day ones. */
export const GREETINGS: Record<'any' | DayPart, Bank> = {
  any: bank([
    L('wave', 'Hi hi! Ready when you are.', 'สวัสดี! พร้อมเมื่อไหร่ก็บอกนะ'),
    L('wave', 'Hey there! Nice to see you.', 'ไงเพื่อน ดีใจที่เจอกันนะ'),
    L('happy', "Yay, you're here! Let's have a good day.", 'เย้ ได้เจอกันแล้ว วันนี้ไปด้วยกันนะ'),
  ]),
  morning: bank([
    L('wave', 'Good morning! A fresh day, a fresh start.', 'อรุณสวัสดิ์! วันใหม่เริ่มต้นใหม่อีกครั้ง'),
    L('happy', 'Morning! Breakfast whenever you like.', 'เช้านี้สดใสจัง กินข้าวเช้าเมื่อพร้อมนะ'),
  ]),
  afternoon: bank([
    L('wave', "Good afternoon! How's your day going?", 'สวัสดีตอนบ่าย! วันนี้เป็นไงบ้าง'),
    L('happy', 'Afternoon! Remember to sip some water.', 'บ่ายแล้วนะ อย่าลืมจิบน้ำด้วยนะ'),
  ]),
  evening: bank([
    L('wave', 'Good evening! You made it through the day.', 'สวัสดีตอนเย็น! ผ่านมาอีกวันแล้วนะ'),
    L('happy', 'Evening! Dinner is a nice moment to slow down.', 'ช่วงเย็นแล้ว ค่อยๆ พักและกินมื้อเย็นสบายๆ นะ'),
  ]),
  night: bank([
    L('sleepy', 'Hello, night owl! Rest well soon.', 'สวัสดียามดึก! อย่าลืมพักผ่อนนะ'),
    L('sleepy', 'Still up? A little rest helps tomorrow.', 'ดึกแล้วนะ พักผ่อนให้เต็มที่เพื่อพรุ่งนี้'),
  ]),
};

export interface PickOptions {
  /** 0-23, used for time-aware greetings (default: now) */
  hour?: number;
  /** random source in [0,1) (for tests) */
  rng?: () => number;
  /** avoid returning this exact text (so the same line does not repeat back-to-back) */
  exclude?: string;
}

/** Pick a supportive line (text + matching expression). Pure apart from `rng`/clock defaults. */
export function pickReaction(event: MascotEvent, lang: Lang, opts: PickOptions = {}): Line {
  const rng = opts.rng ?? Math.random;
  const language: Lang = lang === 'th' ? 'th' : 'en';
  let pool: Line[];
  if (event === 'greeting') {
    const hour = opts.hour ?? new Date().getHours();
    pool = [...GREETINGS[dayPart(hour)][language], ...GREETINGS[dayPart(hour)][language], ...GREETINGS.any[language]];
  } else {
    pool = LINES[event]?.[language] ?? LINES.idle[language];
  }
  const filtered = opts.exclude ? pool.filter((l) => l.text !== opts.exclude) : pool;
  const from = filtered.length ? filtered : pool;
  return from[Math.min(Math.floor(rng() * from.length), from.length - 1)];
}

/** Convenience: just the text. */
export function pickLine(event: MascotEvent, lang: Lang, opts: PickOptions = {}): string {
  return pickReaction(event, lang, opts).text;
}

/** Every line in the app, for tests. */
export function allLines(): string[] {
  const out: string[] = [];
  const add = (b: Bank) => { out.push(...b.en.map((l) => l.text), ...b.th.map((l) => l.text)); };
  Object.values(LINES).forEach(add);
  Object.values(GREETINGS).forEach(add);
  return out;
}
