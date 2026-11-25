import { useEffect, useState } from 'react';
import { todayKey } from '../../lib/dates';

/** Today's local date key; refreshes when the app returns to the foreground or the clock rolls past midnight. */
export function useToday(): string {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const check = () => setToday(todayKey());
    const id = window.setInterval(check, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return today;
}
