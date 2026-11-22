import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type OperatingSystemKind = 'windows' | 'macos' | 'ios' | 'android' | 'linux' | 'other';
export type BrowserKind = 'chrome' | 'edge' | 'safari' | 'firefox' | 'other';

export type BrowserInstallPlatform =
  | 'windows-edge'
  | 'windows-chrome'
  | 'macos-edge'
  | 'macos-chrome'
  | 'macos-safari'
  | 'ios-safari'
  | 'firefox'
  | 'other';

export interface DetectedClientEnvironment {
  os: OperatingSystemKind;
  browser: BrowserKind;
  platform: BrowserInstallPlatform;
  safariMajorVersion: number | null;
  environmentLabel: string;
}

function detectEnvironment(): DetectedClientEnvironment {
  if (typeof navigator === 'undefined') {
    return {
      os: 'other',
      browser: 'other',
      platform: 'other',
      safariMajorVersion: null,
      environmentLabel: 'Trình duyệt web',
    };
  }

  const ua = navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const uaDataPlatform = (
    navigator as unknown as { userAgentData?: { platform?: string } }
  ).userAgentData?.platform?.toLowerCase();
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  // Nhận diện hệ điều hành (phân biệt rõ iPadOS giả lập Macintosh với macOS thật)
  let os: OperatingSystemKind = 'other';
  if (/iphone|ipad|ipod/.test(uaLower) || (/macintosh|mac os x/.test(uaLower) && maxTouchPoints > 1)) {
    os = 'ios';
  } else if (uaDataPlatform === 'macos' || /macintosh|mac os x/.test(uaLower)) {
    os = 'macos';
  } else if (uaDataPlatform === 'windows' || /windows|win32|win64/.test(uaLower)) {
    os = 'windows';
  } else if (/android/.test(uaLower)) {
    os = 'android';
  } else if (/linux/.test(uaLower)) {
    os = 'linux';
  }

  // Nhận diện trình duyệt
  let browser: BrowserKind = 'other';
  if (uaLower.includes('edg/') || uaLower.includes('edga/') || uaLower.includes('edgios/')) {
    browser = 'edge';
  } else if (uaLower.includes('firefox/') || uaLower.includes('fxios/')) {
    browser = 'firefox';
  } else if (
    (uaLower.includes('chrome/') || uaLower.includes('crios/')) &&
    !uaLower.includes('edg/') &&
    !uaLower.includes('opr/')
  ) {
    browser = 'chrome';
  } else if (
    uaLower.includes('safari/') &&
    !uaLower.includes('chrome/') &&
    !uaLower.includes('chromium/') &&
    !uaLower.includes('edg/')
  ) {
    browser = 'safari';
  }

  let safariMajorVersion: number | null = null;
  if (browser === 'safari') {
    const versionMatch = ua.match(/Version\/(\d+)/i);
    if (versionMatch) {
      safariMajorVersion = parseInt(versionMatch[1], 10);
    }
  }

  let platform: BrowserInstallPlatform = 'other';
  if (os === 'ios') {
    platform = 'ios-safari';
  } else if (browser === 'firefox') {
    platform = 'firefox';
  } else if (os === 'macos') {
    if (browser === 'safari') platform = 'macos-safari';
    else if (browser === 'edge') platform = 'macos-edge';
    else if (browser === 'chrome') platform = 'macos-chrome';
  } else if (os === 'windows') {
    if (browser === 'edge') platform = 'windows-edge';
    else if (browser === 'chrome') platform = 'windows-chrome';
  } else {
    if (browser === 'edge') platform = 'windows-edge';
    else if (browser === 'chrome') platform = 'windows-chrome';
  }

  const osLabelMap: Record<OperatingSystemKind, string> = {
    windows: 'Windows',
    macos: 'macOS',
    ios: 'iOS / iPadOS',
    android: 'Android',
    linux: 'Linux',
    other: 'Máy tính',
  };

  const browserLabelMap: Record<BrowserKind, string> = {
    chrome: 'Google Chrome',
    edge: 'Microsoft Edge',
    safari: safariMajorVersion ? `Safari ${safariMajorVersion}` : 'Safari',
    firefox: 'Mozilla Firefox',
    other: 'Trình duyệt khác',
  };

  return {
    os,
    browser,
    platform,
    safariMajorVersion,
    environmentLabel: `${osLabelMap[os]} · ${browserLabelMap[browser]}`,
  };
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

// Giữ deferredPrompt ở cấp module để không mất khi chuyển component/trang
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

function notifyListeners() {
  promptListeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });
  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    notifyListeners();
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [env] = useState<DetectedClientEnvironment>(detectEnvironment);

  useEffect(() => {
    const syncState = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(detectStandalone());
    };

    const handleInstalled = () => {
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = () => setIsInstalled(detectStandalone());

    promptListeners.add(syncState);
    window.addEventListener('appinstalled', handleInstalled);
    mediaQuery.addEventListener?.('change', handleMediaChange);

    syncState();

    return () => {
      promptListeners.delete(syncState);
      window.removeEventListener('appinstalled', handleInstalled);
      mediaQuery.removeEventListener?.('change', handleMediaChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = sharedDeferredPrompt || deferredPrompt;
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    }
    return outcome;
  }, [deferredPrompt]);

  // Chỉ sử dụng lời nhắc cài đặt gốc khi trình duyệt thực sự phát sự kiện beforeinstallprompt (Chrome/Edge)
  const canPromptInstall = Boolean(deferredPrompt) && env.browser !== 'safari';

  return {
    canPromptInstall,
    isInstalled,
    isIOS: env.os === 'ios',
    isMacOS: env.os === 'macos',
    isWindows: env.os === 'windows',
    os: env.os,
    browser: env.browser,
    safariMajorVersion: env.safariMajorVersion,
    environmentLabel: env.environmentLabel,
    platform: env.platform,
    install,
  };
}
