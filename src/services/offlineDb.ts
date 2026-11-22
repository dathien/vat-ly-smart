/**
 * IndexedDB Storage Engine cho PHYSICS LAB SMART 2026
 * - Lưu các gói học liệu công khai đã tải (offline_packs)
 * - Lưu tiến trình thực hành Lab 2D / 3D khi ngoại tuyến (offline_practices)
 * - Không lưu mật khẩu, token xác thực hoặc đáp án bài thi bảo mật.
 */

export const OFFLINE_DB_NAME = 'physics_lab_smart_offline_v1';
export const OFFLINE_DB_VERSION = 1;

export type OfflinePackId =
  | 'grade-10'
  | 'grade-11'
  | 'grade-12'
  | 'space-3d'
  | 'public-library';

export interface OfflinePackRecord {
  packId: OfflinePackId;
  title: string;
  version: string;
  downloadedAt: string;
  sizeBytes: number;
  itemCount: number;
  verifiedAssets: string[];
  missingAssets: string[];
  verifiedComplete: boolean;
  payloadSummary: {
    lessonsCount: number;
    experiments2dCount: number;
    sims3dCount: number;
    formulasCount: number;
    encyclopediaCount: number;
  };
  /** Chỉ chứa dữ liệu học liệu công khai (không chứa đáp án thi bảo mật) */
  data: Record<string, unknown>;
}

export type PracticeSyncStatus = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

export interface OfflinePracticeRecord {
  id: string;
  clientMutationId: string;
  sourceType: 'lab-2d' | 'sim-3d';
  experimentId: string;
  experimentCode: string;
  experimentTitle: string;
  grade: 10 | 11 | 12;
  params: Record<string, number>;
  observation: string;
  trials: { index: number; x: number; y: number; note: string }[];
  conclusion: string;
  savedAt: string;
  updatedAt: string;
  syncStatus: PracticeSyncStatus;
  syncMessage?: string;
  syncedAt?: string;
  remoteId?: string;
  ownerUid?: string;
  firestoreSynced?: boolean;
}

const STORE_PACKS = 'offline_packs';
const STORE_PRACTICES = 'offline_practices';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu dữ liệu ngoại tuyến.'));
      return;
    }
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PACKS)) {
        db.createObjectStore(STORE_PACKS, { keyPath: 'packId' });
      }
      if (!db.objectStoreNames.contains(STORE_PRACTICES)) {
        const practiceStore = db.createObjectStore(STORE_PRACTICES, { keyPath: 'id' });
        practiceStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        practiceStore.createIndex('clientMutationId', 'clientMutationId', { unique: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không thể mở cơ sở dữ liệu IndexedDB.'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openOfflineDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Lỗi giao dịch IndexedDB.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error('Giao dịch IndexedDB thất bại.'));
        };
      })
  );
}

// ============================================================================
// OFFLINE PACKS CRUD
// ============================================================================
export async function getAllOfflinePacks(): Promise<OfflinePackRecord[]> {
  try {
    return await runTx<OfflinePackRecord[]>(STORE_PACKS, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export async function getOfflinePack(packId: OfflinePackId): Promise<OfflinePackRecord | undefined> {
  try {
    return await runTx<OfflinePackRecord | undefined>(STORE_PACKS, 'readonly', (s) => s.get(packId));
  } catch {
    return undefined;
  }
}

export async function putOfflinePack(record: OfflinePackRecord): Promise<void> {
  await runTx(STORE_PACKS, 'readwrite', (s) => s.put(record));
}

export async function deleteOfflinePack(packId: OfflinePackId): Promise<void> {
  await runTx(STORE_PACKS, 'readwrite', (s) => s.delete(packId));
}

// ============================================================================
// OFFLINE PRACTICES CRUD
// ============================================================================
export async function getAllOfflinePractices(): Promise<OfflinePracticeRecord[]> {
  try {
    const items = await runTx<OfflinePracticeRecord[]>(STORE_PRACTICES, 'readonly', (s) => s.getAll());
    return items.sort((a, b) => (b.updatedAt || b.savedAt).localeCompare(a.updatedAt || a.savedAt));
  } catch {
    return [];
  }
}

export async function saveOfflinePractice(
  input: Omit<OfflinePracticeRecord, 'id' | 'clientMutationId' | 'savedAt' | 'updatedAt' | 'syncStatus'> & {
    id?: string;
    clientMutationId?: string;
    savedAt?: string;
    syncStatus?: PracticeSyncStatus;
  }
): Promise<OfflinePracticeRecord> {
  const now = new Date().toISOString();
  const id = input.id || `prac_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const clientMutationId =
    input.clientMutationId || `mut_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const record: OfflinePracticeRecord = {
    id,
    clientMutationId,
    sourceType: input.sourceType,
    experimentId: input.experimentId,
    experimentCode: input.experimentCode,
    experimentTitle: input.experimentTitle,
    grade: input.grade,
    params: { ...input.params },
    observation: input.observation,
    trials: Array.isArray(input.trials) ? input.trials : [],
    conclusion: input.conclusion,
    savedAt: input.savedAt || now,
    updatedAt: now,
    syncStatus: input.syncStatus || 'pending',
    ownerUid: input.ownerUid,
  };

  await runTx(STORE_PRACTICES, 'readwrite', (s) => s.put(record));
  window.dispatchEvent(new CustomEvent('pls-offline-practices-changed'));
  return record;
}

export async function updateOfflinePractice(record: OfflinePracticeRecord): Promise<void> {
  const updated: OfflinePracticeRecord = {
    ...record,
    updatedAt: new Date().toISOString(),
  };
  await runTx(STORE_PRACTICES, 'readwrite', (s) => s.put(updated));
  window.dispatchEvent(new CustomEvent('pls-offline-practices-changed'));
}

export async function deleteOfflinePractice(id: string): Promise<void> {
  await runTx(STORE_PRACTICES, 'readwrite', (s) => s.delete(id));
  window.dispatchEvent(new CustomEvent('pls-offline-practices-changed'));
}

export async function countPendingOfflinePractices(): Promise<number> {
  const all = await getAllOfflinePractices();
  return all.filter((p) => p.syncStatus === 'pending' || p.syncStatus === 'failed').length;
}
