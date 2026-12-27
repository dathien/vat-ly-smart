import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthUserProfile } from '../../types/lms';
import {
  deleteOfflinePractice,
  getAllOfflinePacks,
  getAllOfflinePractices,
  OfflinePackId,
  OfflinePackRecord,
  OfflinePracticeRecord,
} from '../../services/offlineDb';
import {
  downloadOfflinePack,
  formatBytes,
  getDeviceStorageEstimate,
  getOfflinePackCatalog,
  OFFLINE_PACK_VERSION,
  OfflineSyncSummary,
  removeOfflinePack,
  StorageEstimateInfo,
  syncOfflinePracticesToCloud,
} from '../../services/offlinePackManager';

interface OfflineManagerPageProps {
  authUser: AuthUserProfile | null;
  isOnline: boolean;
  onVerifyConnection: () => Promise<boolean>;
  onSyncPhaseChange: (phase: 'idle' | 'syncing' | 'success' | 'error', note?: string) => void;
  onAfterSyncSuccess?: () => void;
  onCheckUpdate?: () => Promise<boolean | void> | void;
  checkingUpdate?: boolean;
}

export const OfflineManagerPage: React.FC<OfflineManagerPageProps> = ({
  authUser,
  isOnline,
  onVerifyConnection,
  onSyncPhaseChange,
  onAfterSyncSuccess,
  onCheckUpdate,
  checkingUpdate = false,
}) => {
  const catalog = useMemo(() => getOfflinePackCatalog(), []);
  const [downloadedPacks, setDownloadedPacks] = useState<Record<string, OfflinePackRecord>>({});
  const [practices, setPractices] = useState<OfflinePracticeRecord[]>([]);
  const [storage, setStorage] = useState<StorageEstimateInfo>({
    usageBytes: 0,
    quotaBytes: 0,
    availableBytes: 0,
    supported: false,
  });

  const [activeDownloads, setActiveDownloads] = useState<
    Record<string, { percent: number; stage: string }>
  >({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(
    null
  );
  const [syncing, setSyncing] = useState(false);
  const [checkingNet, setCheckingNet] = useState(false);
  const [expandedPracticeId, setExpandedPracticeId] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    const [packs, savedPractices, est] = await Promise.all([
      getAllOfflinePacks(),
      getAllOfflinePractices(),
      getDeviceStorageEstimate(),
    ]);
    const map: Record<string, OfflinePackRecord> = {};
    packs.forEach((p) => {
      map[p.packId] = p;
    });
    setDownloadedPacks(map);
    setPractices(savedPractices);
    setStorage(est);
  }, []);

  useEffect(() => {
    void loadState();
    const handler = () => void loadState();
    window.addEventListener('pls-offline-practices-changed', handler);
    return () => window.removeEventListener('pls-offline-practices-changed', handler);
  }, [loadState]);

  const totalPackBytes = useMemo(
    () => Object.values(downloadedPacks).reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
    [downloadedPacks]
  );

  const verifiedPackCount = useMemo(
    () => Object.values(downloadedPacks).filter((p) => p.verifiedComplete).length,
    [downloadedPacks]
  );

  const pendingSyncCount = useMemo(
    () => practices.filter((p) => p.syncStatus === 'pending' || p.syncStatus === 'failed').length,
    [practices]
  );

  const handleDownloadPack = async (packId: OfflinePackId) => {
    setFeedback(null);
    const reachable = await onVerifyConnection();
    if (!reachable) {
      setFeedback({
        type: 'err',
        text: 'Không có kết nối Internet thực tế để tải gói tài nguyên mới. Hãy kết nối mạng trước khi tải.',
      });
      return;
    }

    setActiveDownloads((prev) => ({
      ...prev,
      [packId]: { percent: 2, stage: 'Chuẩn bị tải...' },
    }));
    try {
      const rec = await downloadOfflinePack(packId, (percent, stage) => {
        setActiveDownloads((prev) => ({
          ...prev,
          [packId]: { percent, stage },
        }));
      });
      await loadState();
      setFeedback({
        type: 'ok',
        text: `Đã tải và xác minh đầy đủ "${rec.title}" (${formatBytes(rec.sizeBytes)}). Có thể sử dụng ngoại tuyến.`,
      });
    } catch (err: unknown) {
      await loadState();
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Tải gói ngoại tuyến không hoàn tất.',
      });
    } finally {
      setActiveDownloads((prev) => {
        const next = { ...prev };
        delete next[packId];
        return next;
      });
    }
  };

  const handleRemovePack = async (packId: OfflinePackId, title: string) => {
    setFeedback(null);
    await removeOfflinePack(packId);
    await loadState();
    setFeedback({
      type: 'ok',
      text: `Đã xóa gói dữ liệu ngoại tuyến "${title}" khỏi thiết bị.`,
    });
  };

  const handleSyncAll = async () => {
    setFeedback(null);
    setSyncing(true);
    onSyncPhaseChange('syncing', 'Đang đồng bộ bài thực hành...');
    try {
      const summary: OfflineSyncSummary = await syncOfflinePracticesToCloud(authUser);
      await loadState();
      if (summary.failed > 0 || summary.conflicts > 0) {
        onSyncPhaseChange('error', summary.message);
        setFeedback({ type: 'warn', text: summary.message });
      } else if (summary.synced > 0 || summary.skippedDuplicates > 0) {
        onSyncPhaseChange('success', summary.message);
        setFeedback({ type: 'ok', text: summary.message });
        onAfterSyncSuccess?.();
      } else {
        onSyncPhaseChange('idle', summary.message);
        setFeedback({ type: 'ok', text: summary.message });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đồng bộ thất bại.';
      onSyncPhaseChange('error', msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setSyncing(false);
    }
  };

  const handleDeletePractice = async (id: string) => {
    await deleteOfflinePractice(id);
    await loadState();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
            <HardDrive className="w-4 h-4" />
            PWA & Chế độ Ngoại tuyến · Phiên bản gói {OFFLINE_PACK_VERSION}
          </div>
          <h1 className="pls-page-title text-slate-900">Quản lý dữ liệu ngoại tuyến</h1>
          <p className="text-sm text-slate-600">
            Chủ động chọn tải học liệu công khai Vật lý 10–11–12 và mô phỏng 3D về thiết bị để thực hành không cần Internet. Tuyệt đối không lưu đáp án thi bảo mật, mật khẩu hoặc token vào gói ngoại tuyến.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
              isOnline
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            {isOnline ? 'Trực tuyến (đã xác minh máy chủ)' : 'Đang ngoại tuyến'}
          </span>
          <button
            type="button"
            disabled={checkingNet}
            onClick={async () => {
              setCheckingNet(true);
              const ok = await onVerifyConnection();
              setCheckingNet(false);
              setFeedback({
                type: ok ? 'ok' : 'warn',
                text: ok
                  ? 'Kiểm tra kết nối thực tế thành công: Máy chủ đang phản hồi.'
                  : 'Không liên lạc được tới máy chủ. Ứng dụng đang chạy ở chế độ ngoại tuyến.',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingNet ? 'animate-spin' : ''}`} />
            Kiểm tra mạng
          </button>
          {onCheckUpdate && (
            <button
              type="button"
              disabled={checkingUpdate || !isOnline}
              onClick={() => {
                setFeedback(null);
                void Promise.resolve(onCheckUpdate()).then((found) => {
                  if (found === false) {
                    setFeedback({
                      type: 'ok',
                      text: 'Ứng dụng đang ở phiên bản mới nhất trên thiết bị.',
                    });
                  }
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-800 text-xs font-semibold"
            >
              <Download className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-pulse' : ''}`} />
              {checkingUpdate ? 'Đang kiểm tra...' : 'Kiểm tra cập nhật'}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'warn'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Storage Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-sky-600" />
            Gói học liệu đã tải & xác minh
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono-tabular">
            {verifiedPackCount} / {catalog.length}
          </div>
          <div className="text-xs text-slate-500">
            Dung lượng gói cục bộ: <strong className="text-slate-800">{formatBytes(totalPackBytes)}</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
            Bộ nhớ trình duyệt khả dụng
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono-tabular">
            {storage.supported ? formatBytes(storage.availableBytes) : 'Chưa hỗ trợ đọc'}
          </div>
          <div className="text-xs text-slate-500">
            {storage.supported
              ? `Đang dùng ${formatBytes(storage.usageBytes)} / Hạn mức ${formatBytes(storage.quotaBytes)}`
              : 'Trình duyệt tự quản lý hạn mức IndexedDB & Cache Storage'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <CloudUpload className="w-3.5 h-3.5 text-emerald-600" />
            Bài thực hành lưu ngoại tuyến
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono-tabular">
            {practices.length} bài
          </div>
          <div className="text-xs text-slate-500">
            Chờ đồng bộ: <strong className="text-amber-700">{pendingSyncCount} bài</strong>
          </div>
        </div>
      </div>

      {/* Honest Warning when user has not downloaded any offline pack yet */}
      {verifiedPackCount === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <CloudOff className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div>
            <strong>Chưa có gói dữ liệu ngoại tuyến nào được tải về thiết bị.</strong> Nếu ngắt Internet ngay lúc này, các tài nguyên hoặc mô phỏng 3D chưa được trình duyệt lưu cache trước đó có thể chưa mở được. Hãy chọn tải ít nhất một khối lớp hoặc gói mô phỏng 3D bên dưới trước khi dùng ngoại tuyến.
          </div>
        </div>
      )}

      {/* Selective Offline Resource Packs */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          1. Chọn tải gói tài nguyên theo khối lớp & Phòng Lab
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {catalog.map((pack) => {
            const saved = downloadedPacks[pack.id];
            const progress = activeDownloads[pack.id];
            const isOutdated = Boolean(saved && saved.version !== OFFLINE_PACK_VERSION);
            const isReady = Boolean(saved && saved.verifiedComplete && !isOutdated);

            return (
              <div
                key={pack.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{pack.title}</h3>
                      <div className="text-xs font-medium text-sky-700 mt-0.5">{pack.subtitle}</div>
                    </div>
                    {isReady ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã tải đầy đủ
                      </span>
                    ) : isOutdated ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                        Có phiên bản mới
                      </span>
                    ) : saved && !saved.verifiedComplete ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                        Thiếu tệp · Cần tải lại
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold whitespace-nowrap shrink-0">
                        Chưa tải
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{pack.description}</p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                    <span>
                      Dung lượng dự kiến:{' '}
                      <strong className="font-mono-tabular text-slate-700">
                        {formatBytes(pack.estimatedBytes)}
                      </strong>
                    </span>
                    {saved && (
                      <>
                        <span>
                          Đã lưu:{' '}
                          <strong className="font-mono-tabular text-slate-700">
                            {formatBytes(saved.sizeBytes)}
                          </strong>
                        </span>
                        <span>
                          Lúc: {new Date(saved.downloadedAt).toLocaleString('vi-VN')}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {progress && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-sky-800 font-medium">
                      <span>{progress.stage}</span>
                      <span className="font-mono-tabular">{progress.percent}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all duration-200"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={Boolean(progress) || !isOnline}
                    onClick={() => void handleDownloadPack(pack.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {isReady || isOutdated ? (
                      <RefreshCw className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {isOutdated
                      ? 'Cập nhật gói mới'
                      : isReady
                      ? 'Tải lại / Kiểm tra lại'
                      : 'Tải về để dùng offline'}
                  </button>

                  {saved && (
                    <button
                      type="button"
                      disabled={Boolean(progress)}
                      onClick={() => void handleRemovePack(pack.id, pack.title)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xóa khỏi máy
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Saved Offline Practices & Safe Sync */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. Bài thực hành lưu cục bộ (IndexedDB) & Đồng bộ an toàn
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Dữ liệu thực hành Lab 2D/3D được lưu bền vững ngay cả khi đóng trình duyệt hoặc cập nhật ứng dụng. Chỉ đồng bộ vào tài khoản đã đăng nhập hợp lệ và không bao giờ tự nộp bài thi đã hết hạn.
            </p>
          </div>
          <button
            type="button"
            disabled={syncing || pendingSyncCount === 0 || !isOnline || !authUser}
            onClick={() => void handleSyncAll()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
          >
            <CloudUpload className="w-4 h-4" />
            {syncing
              ? 'Đang đồng bộ...'
              : `Đồng bộ lên tài khoản (${pendingSyncCount})`}
          </button>
        </div>

        {!authUser && pendingSyncCount > 0 && (
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
            Bạn đang có <strong>{pendingSyncCount} bài thực hành</strong> lưu trên máy. Khi có mạng, hãy đăng nhập tài khoản Giáo viên hoặc Học sinh hợp lệ rồi bấm nút Đồng bộ.
          </div>
        )}

        {practices.length === 0 ? (
          <div className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Chưa có bài thực hành ngoại tuyến nào được lưu. Hãy mở một bài trong Phòng Lab 2D hoặc Mô phỏng 3D và nhấn <strong>Lưu kết quả / Lưu thực hành ngoại tuyến</strong>.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {practices.map((item) => {
              const isExpanded = expandedPracticeId === item.id;
              return (
                <div key={item.id} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-700">
                          {item.sourceType === 'sim-3d' ? '[3D]' : `[${item.experimentCode}]`}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {item.experimentTitle}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            item.syncStatus === 'synced'
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.syncStatus === 'conflict'
                              ? 'bg-amber-50 text-amber-800'
                              : item.syncStatus === 'failed'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {item.syncStatus === 'synced'
                            ? 'Đã đồng bộ'
                            : item.syncStatus === 'syncing'
                            ? 'Đang đồng bộ'
                            : item.syncStatus === 'conflict'
                            ? 'Xung đột tài khoản'
                            : item.syncStatus === 'failed'
                            ? 'Đồng bộ thất bại'
                            : 'Chờ đồng bộ'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Lưu lúc: {new Date(item.savedAt).toLocaleString('vi-VN')} · Lớp {item.grade} ·{' '}
                        {item.trials.length} mẫu đo · {Object.keys(item.params).length} thông số
                      </div>
                      {item.syncMessage && (
                        <div className="text-[11px] text-slate-600 mt-0.5">{item.syncMessage}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedPracticeId(isExpanded ? null : item.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePractice(item.id)}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                        title="Xóa bản ghi cục bộ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
                      <div>
                        <strong className="text-slate-800">Thông số mô phỏng:</strong>{' '}
                        <span className="font-mono text-slate-700">
                          {Object.entries(item.params)
                            .map(([k, v]) => `${k}=${v}`)
                            .join(', ') || 'Mặc định'}
                        </span>
                      </div>
                      {item.observation && (
                        <div>
                          <strong className="text-slate-800">Kết quả quan sát:</strong>{' '}
                          <span className="text-slate-700">{item.observation}</span>
                        </div>
                      )}
                      <div>
                        <strong className="text-slate-800">Nhận xét / Kết luận:</strong>{' '}
                        <span className="text-slate-700">{item.conclusion || '(Chưa nhập)'}</span>
                      </div>
                      {item.trials.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-1 pr-3">Lần đo</th>
                                <th className="py-1 pr-3">Giá trị X</th>
                                <th className="py-1 pr-3">Giá trị Y</th>
                                <th className="py-1">Ghi chú</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.trials.map((t) => (
                                <tr key={t.index} className="border-b border-slate-100">
                                  <td className="py-1 pr-3 font-mono">{t.index}</td>
                                  <td className="py-1 pr-3 font-mono">{t.x}</td>
                                  <td className="py-1 pr-3 font-mono">{t.y}</td>
                                  <td className="py-1">{t.note}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clear Online vs Offline Capability Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Hoạt động Ngoại tuyến (sau khi tải gói)
          </div>
          <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
            <li>Trang chủ, danh mục Vật lý 10–11–12 đã tải</li>
            <li>Phòng Lab 2D (điều chỉnh thông số, chạy/tạm dừng, đồ thị, đo số liệu)</li>
            <li>Mô phỏng 3D WebGL (xoay, thu phóng, thay đổi tham số chính xác)</li>
            <li>Thư viện công thức, Bách khoa Vật lý, Đổi đơn vị SI, Bộ giải từng bước</li>
            <li>Bảng giảng dạy tương tác, Xưởng vẽ hình Vật lý, Lưu bài thực hành cục bộ</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <Wifi className="w-4 h-4 text-sky-600" /> Chức năng yêu cầu Internet
          </div>
          <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
            <li>Đăng nhập Google lần đầu và xác thực tài khoản mới qua Firebase Auth</li>
            <li>Đồng bộ dữ liệu thực hành lên Cloud Firestore và máy chủ LMS</li>
            <li>Giao bài tập, tổ chức kỳ thi trực tuyến và giám sát phòng thi thời gian thực</li>
            <li>Phê duyệt tài khoản giáo viên và thao tác quản trị hệ thống</li>
            <li>Tải gói tài nguyên ngoại tuyến mới hoặc cập nhật phiên bản ứng dụng</li>
          </ul>
        </div>
      </section>
    </div>
  );
};
