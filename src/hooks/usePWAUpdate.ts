import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { cleanupOutdatedPackCaches } from '../services/offlinePackManager';

const RELOAD_GUARD_KEY = 'pls-sw-last-reload-at';
const UPDATE_TIMEOUT_MS = 12000;

/**
 * Quản lý vòng đời Service Worker và cập nhật PWA an toàn:
 * - Không tự ý tải lại trang khi người dùng đang thực hành hoặc nhập dữ liệu.
 * - Kiểm tra trực tiếp registration.waiting trước khi kích hoạt skipWaiting.
 * - Nghe controllerchange kèm khóa chống tải lại lặp vô hạn (sessionStorage).
 * - Có timeout, trạng thái lỗi tiếng Việt, nút Thử lại và hàm kiểm tra cập nhật thủ công.
 * - Tuyệt đối không xóa IndexedDB / localStorage của người dùng.
 */
export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadedRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const updatingRef = useRef(false);
  const needRefreshRef = useRef(false);

  useEffect(() => {
    updatingRef.current = updating;
  }, [updating]);

  useEffect(() => {
    needRefreshRef.current = needRefresh;
  }, [needRefresh]);

  const clearTimer = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const performSingleReload = useCallback(() => {
    if (reloadedRef.current) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
      if (Date.now() - last < 8000) {
        // Tránh vòng lặp tải lại vô hạn trong vòng 8 giây
        setUpdating(false);
        setNeedRefresh(false);
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // sessionStorage không khả dụng
    }
    reloadedRef.current = true;
    clearTimer();
    window.location.reload();
  }, []);

  useEffect(() => {
    let intervalId: number | null = null;
    const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

    const handleControllerChange = () => {
      if (updatingRef.current || needRefreshRef.current) {
        performSingleReload();
      }
    };

    if (hasSW) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateError(null);
          setNeedRefresh(true);
        },
        onOfflineReady() {
          setOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          regRef.current = registration;
          if (registration.waiting) {
            setNeedRefresh(true);
          }
          // Theo dõi worker mới đang cài đặt để cập nhật banner ngay khi installed
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateError(null);
                setNeedRefresh(true);
              }
            });
          });
          // Kiểm tra cập nhật định kỳ mỗi 60 phút khi trực tuyến
          intervalId = window.setInterval(() => {
            if (navigator.onLine) {
              void registration.update().catch(() => {});
            }
          }, 60 * 60 * 1000);
        },
        onRegisterError() {
          // Không chặn ứng dụng nếu môi trường preview không cho phép SW
        },
      });
      updateFnRef.current = updateSW;
    } catch {
      // Môi trường không hỗ trợ Service Worker
    }

    return () => {
      clearTimer();
      if (intervalId !== null) window.clearInterval(intervalId);
      if (hasSW) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, [performSingleReload]);

  const applyUpdate = useCallback(async () => {
    if (updating) return;
    setUpdating(true);
    setUpdateError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setUpdating(false);
      setUpdateError('Hiện không có kết nối Internet. Bạn hãy giữ phiên bản hiện tại và thử lại khi có mạng.');
      return;
    }

    timeoutRef.current = window.setTimeout(() => {
      if (!reloadedRef.current) {
        setUpdating(false);
        setUpdateError('Quá thời gian kích hoạt phiên bản mới. Vui lòng thử lại hoặc tải lại trình duyệt.');
      }
    }, UPDATE_TIMEOUT_MS);

    try {
      // Dọn các gói cache cũ không liên quan tới dữ liệu người dùng (IndexedDB/localStorage giữ nguyên)
      await cleanupOutdatedPackCaches().catch(() => {});

      const reg =
        regRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
          : undefined);

      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else if (updateFnRef.current) {
        await updateFnRef.current(true);
      } else {
        performSingleReload();
        return;
      }

      // Dự phòng nếu worker mới không phát controllerchange trong 2.5 giây sau khi được yêu cầu
      window.setTimeout(() => {
        if (!reloadedRef.current && reg && !reg.waiting) {
          performSingleReload();
        }
      }, 2500);
    } catch {
      clearTimer();
      setUpdating(false);
      setUpdateError('Không thể kích hoạt bản cập nhật mới. Hãy kiểm tra kết nối mạng và thử lại.');
    }
  }, [updating, performSingleReload]);

  const checkForUpdates = useCallback(async (): Promise<boolean> => {
    if (checking) return false;
    setChecking(true);
    setUpdateError(null);
    try {
      const reg =
        regRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : undefined);
      if (reg) {
        regRef.current = reg;
        await reg.update();
        if (reg.waiting) {
          setNeedRefresh(true);
          return true;
        }
      }
      return false;
    } catch {
      setUpdateError('Không thể kiểm tra bản cập nhật mới lúc này.');
      return false;
    } finally {
      setChecking(false);
    }
  }, [checking]);

  const dismissUpdate = useCallback(() => {
    clearTimer();
    setUpdating(false);
    setUpdateError(null);
    setNeedRefresh(false);
  }, []);

  return {
    needRefresh,
    offlineReady,
    updating,
    updateError,
    checking,
    applyUpdate,
    checkForUpdates,
    dismissUpdate,
  };
}
