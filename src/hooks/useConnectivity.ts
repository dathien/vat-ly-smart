import { useCallback, useEffect, useState } from 'react';
import { countPendingOfflinePractices } from '../services/offlineDb';
import { probeServerReachability } from '../services/offlinePackManager';

export type ConnectivityState =
  | 'online'
  | 'offline'
  | 'syncing'
  | 'sync-success'
  | 'sync-error';

export function useConnectivity() {
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [serverReachable, setServerReachable] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncPhase, setSyncPhase] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [syncNote, setSyncNote] = useState<string>('');
  const [pendingCount, setPendingCount] = useState<number>(0);

  const refreshPendingCount = useCallback(async () => {
    const c = await countPendingOfflinePractices();
    setPendingCount(c);
  }, []);

  const verifyConnection = useCallback(async (): Promise<boolean> => {
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setBrowserOnline(navOnline);
    if (!navOnline) {
      setServerReachable(false);
      return false;
    }
    const ok = await probeServerReachability(3500);
    setServerReachable(ok);
    return ok;
  }, []);

  useEffect(() => {
    void verifyConnection();
    void refreshPendingCount();

    const handleOnline = () => {
      setBrowserOnline(true);
      void verifyConnection();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      setServerReachable(false);
    };
    const handlePracticeChanged = () => {
      void refreshPendingCount();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pls-offline-practices-changed', handlePracticeChanged);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pls-offline-practices-changed', handlePracticeChanged);
    };
  }, [verifyConnection, refreshPendingCount]);

  const setSyncResult = useCallback(
    (phase: 'idle' | 'syncing' | 'success' | 'error', note = '') => {
      setSyncPhase(phase);
      setSyncNote(note);
      if (phase === 'success' || phase === 'error') {
        void refreshPendingCount();
      }
    },
    [refreshPendingCount]
  );

  const isOnline = browserOnline && serverReachable;

  let status: ConnectivityState = isOnline ? 'online' : 'offline';
  if (syncPhase === 'syncing') status = 'syncing';
  else if (syncPhase === 'success' && isOnline) status = 'sync-success';
  else if (syncPhase === 'error') status = 'sync-error';

  return {
    isOnline,
    browserOnline,
    serverReachable,
    status,
    syncNote,
    pendingCount,
    verifyConnection,
    setSyncResult,
    refreshPendingCount,
  };
}
