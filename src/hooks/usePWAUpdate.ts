import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { pwaUpdateManager } from '../services/pwaUpdateManager';

/**
 * Thin React hook kết nối với singleton pwaUpdateManager.
 * Đảm bảo chỉ có 1 đăng ký Service Worker, 1 listener controllerchange và 1 kênh BroadcastChannel duy nhất.
 */
export function usePWAUpdate() {
  const snapshot = useSyncExternalStore(
    pwaUpdateManager.subscribe,
    pwaUpdateManager.getSnapshot,
    pwaUpdateManager.getSnapshot
  );

  useEffect(() => {
    pwaUpdateManager.init();
  }, []);

  const applyUpdate = useCallback(() => pwaUpdateManager.applyUpdate(), []);
  const retryUpdate = useCallback(() => pwaUpdateManager.retry(), []);
  const checkForUpdates = useCallback(() => pwaUpdateManager.checkForUpdates({ silent: false }), []);
  const deferUpdate = useCallback(() => pwaUpdateManager.defer(), []);
  const dismissSuccess = useCallback(() => pwaUpdateManager.dismissSuccess(), []);

  return {
    ...snapshot,
    needRefresh: snapshot.phase === 'available',
    checking: snapshot.phase === 'checking',
    updating:
      snapshot.phase === 'saving' ||
      snapshot.phase === 'activating' ||
      snapshot.phase === 'reloading',
    updateError:
      snapshot.phase === 'error' || snapshot.phase === 'offline'
        ? snapshot.errorMessage
        : null,
    applyUpdate,
    retryUpdate,
    checkForUpdates,
    deferUpdate,
    dismissUpdate: deferUpdate,
    dismissSuccess,
  };
}
