import type { AddressInfo } from 'node:net';
import type { Express } from 'express';

export const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const GOOD_MODEL_JSON = {
  isFood: true,
  reply: 'Looks like pad kra pao with a fried egg. This is a rough estimate.',
  foods: [
    { name: 'Pad kra pao with rice', nameTh: 'ข้าวผัดกะเพรา', portion: '1 plate, ~380 g', portionGrams: 380, kcal: 620, proteinG: 24, carbsG: 70, fatG: 25, confidence: 'medium' },
    { name: 'Fried egg', nameTh: 'ไข่ดาว', portion: '1 egg', portionGrams: 50, kcal: 110, proteinG: 6, carbsG: 0.5, fatG: 9, confidence: 'high' },
  ],
  assumptions: ['About 1 tbsp cooking oil'],
  uncertainty: { level: 'medium', notes: ['Rice amount is a guess'] },
  clarifyingQuestion: null,
};

export function geminiOk(obj: unknown, fenced = false): Response {
  const text = fenced ? '```json\n' + JSON.stringify(obj) + '\n```' : JSON.stringify(obj);
  return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

export function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

export async function listen(app: Express): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => server.close(() => r())) });
    });
  });
}
