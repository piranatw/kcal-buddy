import { useCallback, useEffect, useState } from 'react';
import type { StatusResponse } from '../../../shared/api';
import { ApiFailure, api } from '../../lib/api';

type StatusBody =
  | { state: 'loading' }
  | { state: 'ok'; data: StatusResponse }
  | { state: 'error'; message: string };

export type ServerStatus = StatusBody & { refresh: () => void };

/** GET /api/status once on mount, and again whenever refresh() is called. */
export function useServerStatus(): ServerStatus {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<StatusBody>({ state: 'loading' });
  const refresh = useCallback(() => { setResult({ state: 'loading' }); setNonce((n) => n + 1); }, []);

  useEffect(() => {
    let live = true;
    api.status()
      .then((data) => { if (live) setResult({ state: 'ok', data }); })
      .catch((e) => { if (live) setResult({ state: 'error', message: e instanceof ApiFailure ? e.message : 'Unknown error' }); });
    return () => { live = false; };
  }, [nonce]);

  return { ...result, refresh };
}
