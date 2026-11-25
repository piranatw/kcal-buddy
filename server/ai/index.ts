import { createGeminiProvider } from './gemini';
import type { MealVisionProvider } from './provider';

export type { MealVisionProvider } from './provider';

/** Picks the provider from AI_PROVIDER (default "gemini"). Throws a clear error for unknown values. */
export function getProvider(env: NodeJS.ProcessEnv = process.env, fetchImpl?: typeof fetch): MealVisionProvider {
  const name = (env.AI_PROVIDER?.trim() || 'gemini').toLowerCase();
  switch (name) {
    case 'gemini':
      return createGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL, fetchImpl });
    default:
      throw new Error(`Unknown AI_PROVIDER "${name}". Supported providers: gemini.`);
  }
}
