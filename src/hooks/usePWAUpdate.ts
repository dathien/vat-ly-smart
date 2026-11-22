import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { cleanupOutdatedPackCaches } from '../services/offlinePackManager';

/**
 * Quản lý vòng đời Service Worker và cập nhật phiên bản an toàn:
 * - Không tự ý tải lại trang khi người dùng đang thực hành hoặc nhập dữ liệu.
 * - Thông báo khi có phiên bản mới để người dùng chọn thời điểm cập nhật.
 * - Giữ nguyên IndexedDB chứa bài thực hành chưa đồng bộ.
 */
export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setNeedRefresh(true);
        },
        onOfflineReady() {
          setOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            // Kiểm tra cập nhật định kỳ mỗi 60 phút khi đang trực tuyến
            window.setInterval(() => {
              if (navigator.onLine) {
                void registration.update().catch(() => {});
              }
            }, 60 * 60 * 1000);
          }
        },
      });
      updateFnRef.current = updateSW;
    } catch {
      // Môi trường không hỗ trợ Service Worker
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    setUpdating(true);
    try {
      await cleanupOutdatedPackCaches();
      if (updateFnRef.current) {
        await updateFnRef.current(true);
      } else {
        window.location.reload();
      }
    } finally {
      setUpdating(false);
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  return {
    needRefresh,
    offlineReady,
    updating,
    applyUpdate,
    dismissUpdate,
  };
}
