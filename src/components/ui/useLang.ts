import { useApp } from '../../store/store';

export type Lang = 'en' | 'th';

/** Current UI language; falls back to "en" if used outside <AppProvider> (tests, storybook-style previews). */
export function useLang(): Lang {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useApp().data.settings.language === 'th' ? 'th' : 'en';
  } catch {
    return 'en';
  }
}

/** Pick a string by language. */
export function t(lang: Lang, en: string, th: string): string {
  return lang === 'th' ? th : en;
}
