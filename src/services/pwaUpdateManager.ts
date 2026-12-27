import { registerSW } from 'virtual:pwa-register';
import { cleanupOutdatedPackCaches } from './offlinePackManager';

export type PWAUpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'saving'
  | 'activating'
  | 'reloading'
  | 'success'
  | 'deferred'
  | 'offline'
  | 'error';

export interface BuildVersionInfo {
  version: string;
  buildId: string;
  builtAt?: string;
}

export interface PWAUpdateSnapshot {
  phase: PWAUpdatePhase;
  currentBuildId: string;
  availableBuildId: string | null;
  errorMessage: string | null;
  isSupportedEnv: boolean;
  isProductionSW: boolean;
  lastCheckedAt: string | null;
}

const CHANNEL_NAME = 'pls-pwa-update-v1';
const RELOAD_GUARD_KEY = 'pls-sw-last-reload-at';
const PENDING_BUILD_KEY = 'pls-sw-pending-build-id';
const DEFERRED_BUILD_KEY = 'pls-sw-deferred-build-id';
const RELOAD_COOLDOWN_MS = 10_000;
const ACTIVATION_TIMEOUT_MS = 12_000;
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__
    ? __APP_BUILD_ID__
    : 'dev-local';
}

export function isNewBuildAvailable(currentBuildId: string, remote: BuildVersionInfo | null): boolean {
  if (!remote || !remote.buildId) return false;
  if (currentBuildId.startsWith('dev-')) return false;
  return remote.buildId !== currentBuildId;
}

export function canRegisterProductionSW(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!import.meta.env.PROD) return false;
  if (!window.isSecureContext) return false;
  if (!('serviceWorker' in navigator)) return false;
  return true;
}

async function fetchRemoteVersion(): Promise<BuildVersionInfo | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.onLine) {
    return null;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('/version.json', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const data = (await res.json()) as Partial<BuildVersionInfo>;
    if (typeof data.buildId === 'string' && data.buildId.length > 0) {
      return {
        version: typeof data.version === 'string' ? data.version : '0.0.0',
        buildId: data.buildId,
        builtAt: typeof data.builtAt === 'string' ? data.builtAt : undefined,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function verifyServiceWorkerScript(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.onLine) return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('/sw.js', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    // Bảo vệ trường hợp SPA rewrite trả về index.html thay vì file JS Service Worker
    return ct.includes('javascript') || ct.includes('ecmascript');
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

type BroadcastMessage =
  | { type: 'available'; buildId: string | null }
  | { type: 'activating'; buildId: string | null }
  | { type: 'deferred'; buildId: string | null }
  | { type: 'reloaded'; buildId: string };

/**
 * Singleton quản lý duy nhất vòng đời Service Worker & cập nhật PWA cho toàn ứng dụng.
 * - Không đăng ký SW trong môi trường Development / Google AI Studio Preview.
 * - Chỉ giữ 1 listener controllerchange, 1 BroadcastChannel và 1 timer bảo vệ.
 * - Không bao giờ xóa localStorage / IndexedDB / toàn bộ Cache Storage.
 */
class PWAUpdateManager {
  private snapshot: PWAUpdateSnapshot = {
    phase: 'idle',
    currentBuildId: getCurrentBuildId(),
    availableBuildId: null,
    errorMessage: null,
    isSupportedEnv: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    isProductionSW: canRegisterProductionSW(),
    lastCheckedAt: null,
  };

  private listeners = new Set<() => void>();
  private initialized = false;
  private reg: ServiceWorkerRegistration | null = null;
  private updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
  private channel: BroadcastChannel | null = null;
  private activationTimer: number | null = null;
  private checkInterval: number | null = null;
  private successTimer: number | null = null;
  private reloaded = false;
  private activationRequested = false;
  private trackedInstalling = new WeakSet<ServiceWorker>();
  private trackedRegistration = new WeakSet<ServiceWorkerRegistration>();
  private onControllerChangeBound: () => void;
  private onVisibilityChangeBound: () => void;

  constructor() {
    this.onControllerChangeBound = () => this.handleControllerChange();
    this.onVisibilityChangeBound = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void this.checkForUpdates({ silent: true });
      }
    };
  }

  public getSnapshot = (): PWAUpdateSnapshot => this.snapshot;

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(partial: Partial<PWAUpdateSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.listeners.forEach((fn) => fn());
  }

  private clearActivationTimer(): void {
    if (this.activationTimer !== null) {
      window.clearTimeout(this.activationTimer);
      this.activationTimer = null;
    }
  }

  private clearSuccessTimer(): void {
    if (this.successTimer !== null) {
      window.clearTimeout(this.successTimer);
      this.successTimer = null;
    }
  }

  private postBroadcast(msg: BroadcastMessage): void {
    try {
      this.channel?.postMessage(msg);
    } catch {
      // Kênh BroadcastChannel đã đóng hoặc không khả dụng
    }
  }

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Kiểm tra xem tab vừa tải lại từ một bản cập nhật thật hay không
    this.checkPostReloadConfirmation();

    // Tuyệt đối không đăng ký Service Worker production trong Development / Preview
    if (!canRegisterProductionSW()) {
      this.emit({ isProductionSW: false });
      return;
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (ev: MessageEvent<BroadcastMessage>) => {
          this.handleBroadcastMessage(ev.data);
        };
      } catch {
        this.channel = null;
      }
    }

    navigator.serviceWorker.addEventListener('controllerchange', this.onControllerChangeBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    void this.registerProductionSW();

    this.checkInterval = window.setInterval(() => {
      if (navigator.onLine) {
        void this.checkForUpdates({ silent: true });
      }
    }, CHECK_INTERVAL_MS);
  }

  private checkPostReloadConfirmation(): void {
    try {
      const pendingFrom = sessionStorage.getItem(PENDING_BUILD_KEY);
      if (!pendingFrom) return;
      sessionStorage.removeItem(PENDING_BUILD_KEY);
      const current = getCurrentBuildId();
      if (pendingFrom !== current && !current.startsWith('dev-')) {
        this.emit({
          phase: 'success',
          currentBuildId: current,
          availableBuildId: null,
          errorMessage: null,
        });
        this.clearSuccessTimer();
        this.successTimer = window.setTimeout(() => {
          if (this.snapshot.phase === 'success') {
            this.emit({ phase: 'idle' });
          }
        }, 6000);
      }
    } catch {
      // sessionStorage không khả dụng
    }
  }

  private handleBroadcastMessage(msg: BroadcastMessage | undefined): void {
    if (!msg) return;
    if (msg.type === 'available') {
      if (this.snapshot.phase === 'idle' || this.snapshot.phase === 'checking') {
        const deferredId = this.getDeferredBuildId();
        if (msg.buildId && deferredId === msg.buildId) return;
        this.emit({ phase: 'available', availableBuildId: msg.buildId });
      }
    } else if (msg.type === 'deferred') {
      if (this.snapshot.phase === 'available') {
        this.emit({ phase: 'deferred' });
      }
    } else if (msg.type === 'activating') {
      // Tab khác đang kích hoạt bản cập nhật — không tự tải lại tab này để tránh mất nội dung chưa lưu
      if (this.snapshot.phase === 'idle' || this.snapshot.phase === 'deferred') {
        this.emit({ phase: 'available', availableBuildId: msg.buildId });
      }
    } else if (msg.type === 'reloaded') {
      if (msg.buildId && msg.buildId !== this.snapshot.currentBuildId) {
        this.emit({ phase: 'available', availableBuildId: msg.buildId });
      }
    }
  }

  private getDeferredBuildId(): string | null {
    try {
      return sessionStorage.getItem(DEFERRED_BUILD_KEY);
    } catch {
      return null;
    }
  }

  private setDeferredBuildId(buildId: string | null): void {
    try {
      if (buildId) sessionStorage.setItem(DEFERRED_BUILD_KEY, buildId);
      else sessionStorage.removeItem(DEFERRED_BUILD_KEY);
    } catch {
      // ignore
    }
  }

  private async registerProductionSW(): Promise<void> {
    const validScript = await verifyServiceWorkerScript();
    if (!validScript) {
      return;
    }

    try {
      this.updateSWFn = registerSW({
        immediate: true,
        onNeedRefresh: () => {
          void this.handleNewWorkerReady();
        },
        onRegisteredSW: (_swUrl, registration) => {
          if (!registration) return;
          this.attachRegistration(registration);
          if (registration.waiting && navigator.serviceWorker.controller) {
            void this.handleNewWorkerReady();
          } else {
            // Đối chiếu nhẹ version.json khi mở ứng dụng
            void this.checkVersionAgainstServer();
          }
        },
        onRegisterError: () => {
          // Không chặn ứng dụng nếu trình duyệt từ chối đăng ký SW
        },
      });
    } catch {
      // Không chặn luồng chính nếu môi trường không hỗ trợ virtual:pwa-register
    }
  }

  private attachRegistration(registration: ServiceWorkerRegistration): void {
    this.reg = registration;
    if (this.trackedRegistration.has(registration)) return;
    this.trackedRegistration.add(registration);

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker || this.trackedInstalling.has(worker)) return;
      this.trackedInstalling.add(worker);
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          void this.handleNewWorkerReady();
        } else if (worker.state === 'activated' && this.activationRequested) {
          this.performSingleReload();
        }
      });
    };

    if (registration.installing) {
      watchWorker(registration.installing);
    }

    registration.addEventListener('updatefound', () => {
      watchWorker(registration.installing);
    });
  }

  private async checkVersionAgainstServer(): Promise<BuildVersionInfo | null> {
    const remote = await fetchRemoteVersion();
    if (remote && isNewBuildAvailable(this.snapshot.currentBuildId, remote)) {
      const deferredId = this.getDeferredBuildId();
      this.emit({
        availableBuildId: remote.buildId,
        lastCheckedAt: new Date().toISOString(),
        phase: deferredId === remote.buildId ? 'deferred' : 'available',
      });
    }
    return remote;
  }

  private async handleNewWorkerReady(): Promise<void> {
    const remote = await fetchRemoteVersion();
    const candidateId = remote?.buildId || null;

    if (this.activationRequested) {
      // Nếu người dùng đã bấm Cập nhật khi worker còn đang cài đặt thì kích hoạt ngay
      await this.activateWaitingWorker();
      return;
    }

    const deferredId = this.getDeferredBuildId();
    if (candidateId && deferredId === candidateId) {
      this.emit({ availableBuildId: candidateId, phase: 'deferred' });
      return;
    }

    this.emit({
      phase: 'available',
      availableBuildId: candidateId,
      errorMessage: null,
      lastCheckedAt: new Date().toISOString(),
    });
    this.postBroadcast({ type: 'available', buildId: candidateId });
  }

  private handleControllerChange(): void {
    if (!this.activationRequested) return;
    this.performSingleReload();
  }

  private performSingleReload(): void {
    if (this.reloaded) return;
    this.clearActivationTimer();
    this.activationRequested = false;

    try {
      const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
      if (Date.now() - last < RELOAD_COOLDOWN_MS) {
        this.emit({
          phase: 'error',
          errorMessage: 'Ứng dụng vừa tải lại nhưng phiên bản mới chưa đổi. Vui lòng thử tải lại trang thủ công (Ctrl+F5 / Cmd+Shift+R).',
        });
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      sessionStorage.setItem(PENDING_BUILD_KEY, this.snapshot.currentBuildId);
      this.setDeferredBuildId(null);
    } catch {
      // sessionStorage không khả dụng
    }

    this.reloaded = true;
    this.emit({ phase: 'reloading', errorMessage: null });
    this.postBroadcast({ type: 'reloaded', buildId: this.snapshot.availableBuildId || this.snapshot.currentBuildId });
    window.location.reload();
  }

  private async ensureRegistration(): Promise<ServiceWorkerRegistration | null> {
    if (this.reg) return this.reg;
    if (!canRegisterProductionSW()) return null;
    try {
      const existing = await navigator.serviceWorker.getRegistration();
      if (existing) {
        this.attachRegistration(existing);
        return existing;
      }
    } catch {
      // ignore
    }
    return null;
  }

  private async activateWaitingWorker(): Promise<void> {
    const reg = await this.ensureRegistration();

    if (reg?.waiting) {
      // Chỉ gửi duy nhất một thông điệp SKIP_WAITING theo cơ chế Workbox prompt
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return;
    }

    if (reg?.installing) {
      // Trường hợp worker đang cài đặt: chờ sự kiện installed ở attachRegistration
      const installing = reg.installing;
      await new Promise<void>((resolve) => {
        const done = () => {
          installing.removeEventListener('statechange', onChange);
          resolve();
        };
        const onChange = () => {
          if (installing.state === 'installed' || installing.state === 'redundant' || installing.state === 'activated') {
            done();
          }
        };
        installing.addEventListener('statechange', onChange);
      });
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        return;
      }
      if (reg.active && navigator.serviceWorker.controller === reg.active) {
        this.performSingleReload();
        return;
      }
    }

    // Trường hợp không có waiting worker: kiểm tra lại version.json thực tế thay vì timeout máy móc
    const remote = await fetchRemoteVersion();
    if (remote && isNewBuildAvailable(this.snapshot.currentBuildId, remote)) {
      if (this.updateSWFn) {
        await this.updateSWFn(false);
        // Nếu sau updateSW không sinh waiting worker mới nhưng build trên server đã đổi, tải lại 1 lần để nhận HTML mới
        if (!reg?.waiting) {
          this.performSingleReload();
        }
        return;
      }
      this.performSingleReload();
      return;
    }

    // Đã ở phiên bản mới nhất thực tế
    this.clearActivationTimer();
    this.activationRequested = false;
    this.emit({
      phase: 'idle',
      availableBuildId: null,
      errorMessage: null,
      lastCheckedAt: new Date().toISOString(),
    });
  }

  public async checkForUpdates(options?: { silent?: boolean }): Promise<boolean> {
    if (!canRegisterProductionSW()) {
      if (!options?.silent) {
        this.emit({ lastCheckedAt: new Date().toISOString() });
      }
      return false;
    }

    if (this.snapshot.phase === 'saving' || this.snapshot.phase === 'activating' || this.snapshot.phase === 'reloading') {
      return false;
    }

    if (!navigator.onLine) {
      if (!options?.silent) {
        this.emit({ phase: 'offline', errorMessage: 'Hiện không có kết nối Internet để kiểm tra phiên bản mới.' });
      }
      return false;
    }

    if (!options?.silent) {
      this.emit({ phase: 'checking', errorMessage: null });
    }

    try {
      const reg = await this.ensureRegistration();
      if (reg) {
        await reg.update();
      }
      const remote = await fetchRemoteVersion();
      const hasWaiting = Boolean(reg?.waiting && navigator.serviceWorker.controller);
      const hasNewVersion = isNewBuildAvailable(this.snapshot.currentBuildId, remote);

      if (hasWaiting || hasNewVersion) {
        this.setDeferredBuildId(null);
        this.emit({
          phase: 'available',
          availableBuildId: remote?.buildId || this.snapshot.availableBuildId,
          errorMessage: null,
          lastCheckedAt: new Date().toISOString(),
        });
        return true;
      }

      if (!options?.silent) {
        this.emit({
          phase: 'idle',
          availableBuildId: null,
          errorMessage: null,
          lastCheckedAt: new Date().toISOString(),
        });
      }
      return false;
    } catch (err: unknown) {
      if (!options?.silent) {
        this.emit({
          phase: 'error',
          errorMessage:
            err instanceof Error && err.message
              ? err.message
              : 'Không thể kiểm tra phiên bản mới lúc này.',
          lastCheckedAt: new Date().toISOString(),
        });
      }
      return false;
    }
  }

  public async applyUpdate(): Promise<void> {
    if (this.snapshot.phase === 'saving' || this.snapshot.phase === 'activating' || this.snapshot.phase === 'reloading') {
      return;
    }

    if (!canRegisterProductionSW()) {
      this.emit({ phase: 'idle', errorMessage: null });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.emit({
        phase: 'offline',
        errorMessage: 'Không thể cập nhật khi mất kết nối Internet. Phiên bản hiện tại vẫn sử dụng bình thường.',
      });
      return;
    }

    this.clearActivationTimer();
    this.clearSuccessTimer();
    this.setDeferredBuildId(null);

    // Bước 1: Lưu an toàn dữ liệu đang chỉnh sửa trên giao diện (không xóa localStorage/IndexedDB)
    this.emit({ phase: 'saving', errorMessage: null });
    try {
      window.dispatchEvent(new CustomEvent('pls-before-pwa-update'));
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      await cleanupOutdatedPackCaches().catch(() => {});
    } catch {
      // Không chặn luồng cập nhật nếu sự kiện lưu phụ có cảnh báo
    }

    // Bước 2: Kích hoạt worker mới kèm timeout bảo vệ có kiểm tra lại trạng thái thực tế
    this.activationRequested = true;
    this.emit({ phase: 'activating', errorMessage: null });
    this.postBroadcast({ type: 'activating', buildId: this.snapshot.availableBuildId });

    this.activationTimer = window.setTimeout(() => {
      void this.handleActivationTimeout();
    }, ACTIVATION_TIMEOUT_MS);

    try {
      await this.activateWaitingWorker();
    } catch (err: unknown) {
      this.clearActivationTimer();
      this.activationRequested = false;
      this.emit({
        phase: 'error',
        errorMessage:
          err instanceof Error && err.message
            ? err.message
            : 'Không thể kích hoạt phiên bản mới. Vui lòng thử lại.',
      });
    }
  }

  private async handleActivationTimeout(): Promise<void> {
    this.activationTimer = null;
    if (this.reloaded) return;

    // Kiểm tra lại trạng thái thực tế trước khi kết luận lỗi timeout
    const reg = await this.ensureRegistration();
    const remote = await fetchRemoteVersion();
    const buildChanged = isNewBuildAvailable(this.snapshot.currentBuildId, remote);

    if (reg && !reg.waiting && reg.active && (navigator.serviceWorker.controller === reg.active || buildChanged)) {
      this.performSingleReload();
      return;
    }

    this.activationRequested = false;
    this.emit({
      phase: 'error',
      errorMessage: 'Quá thời gian kích hoạt phiên bản mới. Phiên bản hiện tại vẫn hoạt động bình thường; bạn có thể nhấn Thử lại.',
    });
  }

  public async retry(): Promise<void> {
    this.clearActivationTimer();
    this.activationRequested = false;
    this.reloaded = false;
    this.setDeferredBuildId(null);

    if (!navigator.onLine) {
      this.emit({
        phase: 'offline',
        errorMessage: 'Hiện vẫn chưa có kết nối Internet. Vui lòng thử lại khi có mạng.',
      });
      return;
    }

    const found = await this.checkForUpdates({ silent: false });
    if (found) {
      await this.applyUpdate();
    }
  }

  public defer(): void {
    this.clearActivationTimer();
    this.activationRequested = false;
    if (this.snapshot.availableBuildId) {
      this.setDeferredBuildId(this.snapshot.availableBuildId);
    }
    this.emit({ phase: 'deferred', errorMessage: null });
    this.postBroadcast({ type: 'deferred', buildId: this.snapshot.availableBuildId });
  }

  public dismissSuccess(): void {
    this.clearSuccessTimer();
    if (this.snapshot.phase === 'success') {
      this.emit({ phase: 'idle' });
    }
  }

  public dispose(): void {
    this.clearActivationTimer();
    this.clearSuccessTimer();
    if (this.checkInterval !== null) {
      window.clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('controllerchange', this.onControllerChangeBound);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    }
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
    this.initialized = false;
  }
}

export const pwaUpdateManager = new PWAUpdateManager();
