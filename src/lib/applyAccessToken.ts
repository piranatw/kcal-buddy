import { setAccessToken } from './api';

const KEY = 'kcal-buddy:v1';

/** Read settings.accessToken straight from localStorage (the store may not be mounted yet) and hand it to the API client. */
export function applyAccessToken(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const token = JSON.parse(raw)?.settings?.accessToken;
    if (typeof token === 'string' && token) setAccessToken(token);
  } catch {
    /* storage blocked or corrupted JSON: run without a token */
  }
}

// Side effect on import: apply the saved token as soon as the Today screen module loads.
applyAccessToken();
