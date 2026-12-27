import { CURRICULUM_DATA } from '../data/curriculum';
import { ALL_EXPERIMENTS } from '../data/experiments';
import { ENCYCLOPEDIA_DATA, FORMULAS_DATA } from '../data/knowledgeAndBank';
import { SIMULATIONS_3D } from '../data/simulations3d';
import { auth } from '../lib/firebase';
import { AuthUserProfile } from '../types/lms';
import { saveLabReportToFirestore } from './firestoreService';
import { lmsApi } from './lmsApi';
import {
  deleteOfflinePack,
  getAllOfflinePacks,
  getAllOfflinePractices,
  OfflinePackId,
  OfflinePackRecord,
  OfflinePracticeRecord,
  putOfflinePack,
  updateOfflinePractice,
} from './offlineDb';

export const OFFLINE_PACK_VERSION = '2026.1.0';
export const STATIC_PACK_CACHE_NAME = `pls2026-offline-packs-${OFFLINE_PACK_VERSION}`;

export interface OfflinePackDescriptor {
  id: OfflinePackId;
  title: string;
  subtitle: string;
  description: string;
  estimatedBytes: number;
  requiredStaticUrls: string[];
  includes3DEngine?: boolean;
}

const CORE_SHELL_URLS = [
  '/offline.html',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
];

function byteLengthOfJson(obj: unknown): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return JSON.stringify(obj).length * 2;
  }
}

function buildPublicGradePayload(grade: 10 | 11 | 12) {
  const curriculum = CURRICULUM_DATA.find((g) => g.grade === grade);
  // Chỉ trích xuất nội dung bài học công khai — không đóng gói câu hỏi/đáp án bài thi bảo mật
  const publicChapters = (curriculum?.chapters || []).map((ch) => ({
    id: ch.id,
    title: ch.title,
    semester: ch.semester,
    lessons: ch.lessons.map((l) => ({
      id: l.id,
      lessonNumber: l.lessonNumber,
      title: l.title,
      knowledgeType: l.knowledgeType,
      isPracticalLab: l.isPracticalLab,
      objectives: l.objectives,
      knowledgeSummary: l.knowledgeSummary || [],
      labGoal: l.labGoal,
      labDataColumns: l.labDataColumns,
      experimentIds: l.experimentIds,
      sim3dIds: l.sim3dIds,
    })),
  }));

  const experiments2d = ALL_EXPERIMENTS.filter((e) => e.grade === grade);
  const sims3d = SIMULATIONS_3D.filter((s) => s.grade === grade);
  const formulas = FORMULAS_DATA.filter((f) => f.grade === grade);

  return {
    grade,
    chapters: publicChapters,
    experiments2d,
    sims3d,
    formulas,
    summary: {
      lessonsCount: publicChapters.reduce((sum, ch) => sum + ch.lessons.length, 0),
      experiments2dCount: experiments2d.length,
      sims3dCount: sims3d.length,
      formulasCount: formulas.length,
      encyclopediaCount: 0,
    },
  };
}

function buildSpace3DPayload() {
  return {
    simulations: SIMULATIONS_3D,
    summary: {
      lessonsCount: 0,
      experiments2dCount: 0,
      sims3dCount: SIMULATIONS_3D.length,
      formulasCount: 0,
      encyclopediaCount: 0,
    },
  };
}

function buildPublicLibraryPayload() {
  return {
    formulas: FORMULAS_DATA,
    encyclopedia: ENCYCLOPEDIA_DATA,
    extraExperiments: ALL_EXPERIMENTS.filter((e) => e.grade === 'Mở rộng'),
    summary: {
      lessonsCount: 0,
      experiments2dCount: ALL_EXPERIMENTS.filter((e) => e.grade === 'Mở rộng').length,
      sims3dCount: 0,
      formulasCount: FORMULAS_DATA.length,
      encyclopediaCount: ENCYCLOPEDIA_DATA.length,
    },
  };
}

export function getOfflinePackCatalog(): OfflinePackDescriptor[] {
  const g10 = buildPublicGradePayload(10);
  const g11 = buildPublicGradePayload(11);
  const g12 = buildPublicGradePayload(12);
  const s3d = buildSpace3DPayload();
  const lib = buildPublicLibraryPayload();

  return [
    {
      id: 'grade-10',
      title: 'Gói học liệu Vật lý 10 (GDPT 2018)',
      subtitle: `${g10.summary.lessonsCount} bài học · ${g10.summary.experiments2dCount} thí nghiệm 2D · ${g10.summary.sims3dCount} mô phỏng 3D`,
      description:
        'Chương trình Vật lý 10 Kết nối tri thức (HK I & II), thí nghiệm Cơ học 2D, công thức công khai và cấu hình mô phỏng 3D lớp 10.',
      estimatedBytes: byteLengthOfJson(g10) + 420 * 1024,
      requiredStaticUrls: CORE_SHELL_URLS,
    },
    {
      id: 'grade-11',
      title: 'Gói học liệu Vật lý 11 (GDPT 2018)',
      subtitle: `${g11.summary.lessonsCount} bài học · ${g11.summary.experiments2dCount} thí nghiệm 2D · ${g11.summary.sims3dCount} mô phỏng 3D`,
      description:
        'Chương trình Vật lý 11, thí nghiệm Dao động – Sóng – Điện trường – Mạch điện 2D và công thức công khai lớp 11.',
      estimatedBytes: byteLengthOfJson(g11) + 420 * 1024,
      requiredStaticUrls: CORE_SHELL_URLS,
    },
    {
      id: 'grade-12',
      title: 'Gói học liệu Vật lý 12 (GDPT 2018)',
      subtitle: `${g12.summary.lessonsCount} bài học · ${g12.summary.experiments2dCount} thí nghiệm 2D · ${g12.summary.sims3dCount} mô phỏng 3D`,
      description:
        'Chương trình Vật lý 12, thí nghiệm Vật lý nhiệt – Khí lí tưởng – Từ trường – Hạt nhân 2D và công thức công khai lớp 12.',
      estimatedBytes: byteLengthOfJson(g12) + 420 * 1024,
      requiredStaticUrls: CORE_SHELL_URLS,
    },
    {
      id: 'space-3d',
      title: 'Bộ mô phỏng 3D WebGL (Three.js)',
      subtitle: `${s3d.summary.sims3dCount} mô hình tương tác 3D + nạp sẵn lõi WebGL`,
      description:
        'Tải trước bộ dựng mô hình 3D WebGL và toàn bộ cấu hình tham số, góc nhìn camera cho không gian mô phỏng 3D ngoại tuyến.',
      estimatedBytes: byteLengthOfJson(s3d) + 1150 * 1024,
      requiredStaticUrls: CORE_SHELL_URLS,
      includes3DEngine: true,
    },
    {
      id: 'public-library',
      title: 'Thư viện công thức, Bách khoa & Học liệu công khai',
      subtitle: `${lib.summary.formulasCount} công thức · ${lib.summary.encyclopediaCount} mục Bách khoa · Bảng & Xưởng vẽ`,
      description:
        'Tải công thức Vật lý, Bách khoa tra cứu, công cụ đổi đơn vị SI và tài nguyên tĩnh hỗ trợ bảng tương tác, xưởng vẽ hình ngoại tuyến.',
      estimatedBytes: byteLengthOfJson(lib) + 360 * 1024,
      requiredStaticUrls: CORE_SHELL_URLS,
    },
  ];
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  availableBytes: number;
  supported: boolean;
}

export async function getDeviceStorageEstimate(): Promise<StorageEstimateInfo> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usage = est.usage ?? 0;
      const quota = est.quota ?? 0;
      return {
        usageBytes: usage,
        quotaBytes: quota,
        availableBytes: Math.max(0, quota - usage),
        supported: true,
      };
    } catch {
      // Fallback below
    }
  }
  return {
    usageBytes: 0,
    quotaBytes: 0,
    availableBytes: 0,
    supported: false,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Tải gói dữ liệu học liệu ngoại tuyến có kiểm tra dung lượng bộ nhớ khả dụng,
 * kiểm tra đầy đủ từng file trong Cache Storage + nạp trước chunk 3D nếu có,
 * và chỉ báo hoàn tất khi không còn tệp thiếu.
 */
export async function downloadOfflinePack(
  packId: OfflinePackId,
  onProgress?: (percent: number, stage: string) => void
): Promise<OfflinePackRecord> {
  const catalog = getOfflinePackCatalog();
  const desc = catalog.find((c) => c.id === packId);
  if (!desc) {
    throw new Error(`Không tìm thấy gói ngoại tuyến "${packId}".`);
  }

  onProgress?.(5, 'Đang kiểm tra dung lượng bộ nhớ khả dụng...');
  const storage = await getDeviceStorageEstimate();
  if (storage.supported && storage.quotaBytes > 0 && storage.availableBytes < desc.estimatedBytes * 1.5) {
    throw new Error(
      `Bộ nhớ trình duyệt khả dụng (${formatBytes(storage.availableBytes)}) không đủ để tải gói này (cần tối thiểu ${formatBytes(desc.estimatedBytes * 1.5)}).`
    );
  }

  const verifiedAssets: string[] = [];
  const missingAssets: string[] = [];

  // 1. Cache các tệp shell & biểu tượng tĩnh (tuyệt đối không cache /api/* hay Firebase)
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(STATIC_PACK_CACHE_NAME);
    const urls = desc.requiredStaticUrls;
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      onProgress?.(
        10 + Math.round(((i + 1) / urls.length) * 40),
        `Đang tải và xác minh tài nguyên (${i + 1}/${urls.length})...`
      );
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (!res.ok) {
          missingAssets.push(url);
        } else {
          await cache.put(url, res.clone());
          const verified = await cache.match(url);
          if (verified) verifiedAssets.push(url);
          else missingAssets.push(url);
        }
      } catch {
        // Nếu đã có bản hợp lệ trong cache từ trước vẫn kiểm tra lại
        const existing = await cache.match(url);
        if (existing) verifiedAssets.push(url);
        else missingAssets.push(url);
      }
    }
  } else {
    missingAssets.push('CacheStorage-unavailable');
  }

  // 2. Nếu là gói 3D WebGL, nạp trước chunk Space3DPage + ThreeLabViewport để SW/trình duyệt lưu trọn vẹn bundle 3D
  if (desc.includes3DEngine) {
    onProgress?.(60, 'Đang tải trước bộ dựng mô phỏng 3D WebGL (Three.js)...');
    try {
      await import('../components/space3d/ThreeLabViewport');
      verifiedAssets.push('chunk:ThreeLabViewport');
    } catch {
      missingAssets.push('chunk:ThreeLabViewport');
    }
  }

  onProgress?.(78, 'Đang đóng gói dữ liệu học liệu vào IndexedDB...');
  let payloadData: Record<string, unknown>;
  let summary: OfflinePackRecord['payloadSummary'];

  if (packId === 'grade-10' || packId === 'grade-11' || packId === 'grade-12') {
    const gNum = packId === 'grade-10' ? 10 : packId === 'grade-11' ? 11 : 12;
    const built = buildPublicGradePayload(gNum);
    payloadData = {
      grade: built.grade,
      chapters: built.chapters,
      experiments2d: built.experiments2d,
      sims3d: built.sims3d,
      formulas: built.formulas,
    };
    summary = built.summary;
  } else if (packId === 'space-3d') {
    const built = buildSpace3DPayload();
    payloadData = { simulations: built.simulations };
    summary = built.summary;
  } else {
    const built = buildPublicLibraryPayload();
    payloadData = {
      formulas: built.formulas,
      encyclopedia: built.encyclopedia,
      extraExperiments: built.extraExperiments,
    };
    summary = built.summary;
  }

  const sizeBytes = byteLengthOfJson(payloadData) + (desc.includes3DEngine ? 850 * 1024 : 180 * 1024);
  const itemCount =
    summary.lessonsCount +
    summary.experiments2dCount +
    summary.sims3dCount +
    summary.formulasCount +
    summary.encyclopediaCount;

  const verifiedComplete = missingAssets.length === 0;
  const record: OfflinePackRecord = {
    packId,
    title: desc.title,
    version: OFFLINE_PACK_VERSION,
    downloadedAt: new Date().toISOString(),
    sizeBytes,
    itemCount,
    verifiedAssets,
    missingAssets,
    verifiedComplete,
    payloadSummary: summary,
    data: payloadData,
  };

  await putOfflinePack(record);
  onProgress?.(100, verifiedComplete ? 'Đã tải và xác minh đầy đủ!' : 'Hoàn tất một phần (thiếu tệp).');

  if (!verifiedComplete) {
    throw new Error(
      `Gói chưa đầy đủ (thiếu ${missingAssets.length} tài nguyên: ${missingAssets.join(', ')}). Vui lòng kiểm tra kết nối mạng và tải lại.`
    );
  }

  return record;
}

export async function removeOfflinePack(packId: OfflinePackId): Promise<void> {
  await deleteOfflinePack(packId);
  const remaining = await getAllOfflinePacks();
  if (remaining.length === 0 && typeof caches !== 'undefined') {
    await caches.delete(STATIC_PACK_CACHE_NAME);
  }
}

export async function cleanupOutdatedPackCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith('pls2026-offline-packs-') && name !== STATIC_PACK_CACHE_NAME)
      .map((name) => caches.delete(name))
  );
}

/**
 * Kiểm tra kết nối thực tế tới máy chủ (không tin tưởng navigator.onLine đơn lẻ).
 */
export async function probeServerReachability(timeoutMs = 3500): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface OfflineSyncSummary {
  attempted: number;
  synced: number;
  skippedDuplicates: number;
  conflicts: number;
  failed: number;
  message: string;
}

/**
 * Đồng bộ các bài thực hành đã lưu trong IndexedDB lên tài khoản đã xác thực.
 * - Kiểm tra kết nối thực tế trước khi gửi.
 * - Kiểm tra tài khoản đăng nhập hợp lệ (authUser) & quyền ghi Firestore (auth.currentUser.uid === authUser.uid).
 * - Tránh tạo bản ghi trùng bằng clientMutationId.
 * - Không bao giờ tự động nộp bài kiểm tra/thi đã hết hạn.
 */
export async function syncOfflinePracticesToCloud(
  authUser: AuthUserProfile | null
): Promise<OfflineSyncSummary> {
  const all = await getAllOfflinePractices();
  const pending = all.filter((p) => p.syncStatus === 'pending' || p.syncStatus === 'failed');

  if (pending.length === 0) {
    return {
      attempted: 0,
      synced: 0,
      skippedDuplicates: 0,
      conflicts: 0,
      failed: 0,
      message: 'Không có bài thực hành ngoại tuyến nào đang chờ đồng bộ.',
    };
  }

  if (!authUser || authUser.status !== 'active') {
    return {
      attempted: pending.length,
      synced: 0,
      skippedDuplicates: 0,
      conflicts: 0,
      failed: pending.length,
      message:
        'Cần đăng nhập tài khoản Giáo viên hoặc Học sinh hợp lệ trước khi đồng bộ bài thực hành.',
    };
  }

  const reachable = await probeServerReachability();
  if (!reachable) {
    return {
      attempted: pending.length,
      synced: 0,
      skippedDuplicates: 0,
      conflicts: 0,
      failed: pending.length,
      message: 'Không thể kết nối máy chủ thực tế. Dữ liệu vẫn được giữ an toàn trên thiết bị.',
    };
  }

  // Kiểm tra danh sách báo cáo hiện có của học sinh để tránh trùng lặp & phát hiện xung đột
  let existingRemoteReports: { experimentId: string; conclusion: string; submittedAt: string }[] = [];
  if (authUser.role === 'student') {
    try {
      const dash = await lmsApi.getStudentDashboard();
      existingRemoteReports = dash.labReports.map((r) => ({
        experimentId: r.experimentId,
        conclusion: r.conclusion,
        submittedAt: r.submittedAt,
      }));
    } catch {
      // Bỏ qua nếu không đọc được dashboard trước khi đồng bộ
    }
  }

  let synced = 0;
  let skippedDuplicates = 0;
  let conflicts = 0;
  let failed = 0;

  for (const item of pending) {
    // Phát hiện xung đột chủ sở hữu tài khoản khác
    if (item.ownerUid && item.ownerUid !== authUser.uid) {
      conflicts++;
      await updateOfflinePractice({
        ...item,
        syncStatus: 'conflict',
        syncMessage: 'Bản ghi thuộc tài khoản khác trên thiết bị này — đã giữ lại để kiểm tra thủ công.',
      });
      continue;
    }

    // Kiểm tra trùng lặp nội dung đã nộp trước đó (dựa vào dấu định danh clientMutationId)
    const marker = `[offline:${item.clientMutationId}]`;
    const isDuplicate = existingRemoteReports.some(
      (r) => r.experimentId === item.experimentId && r.conclusion.includes(marker)
    );
    if (isDuplicate) {
      skippedDuplicates++;
      await updateOfflinePractice({
        ...item,
        syncStatus: 'synced',
        syncedAt: new Date().toISOString(),
        ownerUid: authUser.uid,
        syncMessage: 'Đã tồn tại trên máy chủ (bỏ qua tạo trùng).',
      });
      continue;
    }

    await updateOfflinePractice({ ...item, syncStatus: 'syncing' });

    try {
      const res = await lmsApi.submitLabReport({
        grade: item.grade,
        experimentId: item.experimentId,
        experimentCode: item.experimentCode,
        experimentTitle: item.experimentTitle,
        goal: item.sourceType === 'sim-3d' ? 'Thực hành mô phỏng 3D ngoại tuyến' : 'Thực hành Lab 2D ngoại tuyến',
        hypothesis: item.observation || 'Quan sát thực hành ngoại tuyến',
        params: item.params,
        trials: item.trials,
        analysisAnswer: item.observation || '',
        conclusion: `${item.conclusion || 'Hoàn thành thực hành cục bộ.'} ${marker}`,
        clientMutationId: item.clientMutationId,
      });

      // Đồng bộ Firestore CHỈ KHI Firebase Auth khớp UID hợp lệ
      let firestoreSynced = false;
      if (auth.currentUser && auth.currentUser.uid === authUser.uid) {
        try {
          await saveLabReportToFirestore({
            id: res.report.id,
            studentUid: authUser.uid,
            teacherId: res.report.teacherId || authUser.uid,
            experimentId: item.experimentId,
            hypothesis: item.observation || 'Thực hành ngoại tuyến',
            conclusion: item.conclusion || 'Hoàn thành thực hành cục bộ.',
            status: 'submitted',
          });
          firestoreSynced = true;
        } catch {
          // Không làm hỏng tiến trình nếu Firestore Rules trên Console chưa mở ghi cho user hiện tại
          firestoreSynced = false;
        }
      }

      synced++;
      await updateOfflinePractice({
        ...item,
        syncStatus: 'synced',
        syncedAt: new Date().toISOString(),
        remoteId: res.report.id,
        ownerUid: authUser.uid,
        firestoreSynced,
        syncMessage: firestoreSynced
          ? 'Đã đồng bộ lên máy chủ LMS và Cloud Firestore.'
          : 'Đã đồng bộ lên máy chủ LMS (Firestore chờ phiên Firebase Auth / Rules hợp lệ).',
      });
    } catch (err: unknown) {
      failed++;
      await updateOfflinePractice({
        ...item,
        syncStatus: 'failed',
        syncMessage: err instanceof Error ? err.message : 'Đồng bộ thất bại.',
      });
    }
  }

  const parts: string[] = [];
  if (synced > 0) parts.push(`đồng bộ thành công ${synced} bài`);
  if (skippedDuplicates > 0) parts.push(`bỏ qua ${skippedDuplicates} bản trùng`);
  if (conflicts > 0) parts.push(`${conflicts} xung đột tài khoản`);
  if (failed > 0) parts.push(`${failed} lỗi`);

  return {
    attempted: pending.length,
    synced,
    skippedDuplicates,
    conflicts,
    failed,
    message: parts.length > 0 ? `Kết quả đồng bộ: ${parts.join(', ')}.` : 'Hoàn tất kiểm tra đồng bộ.',
  };
}
