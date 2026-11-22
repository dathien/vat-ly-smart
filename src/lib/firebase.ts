import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, Firestore, getDocFromServer, getFirestore } from 'firebase/firestore';

/**
 * Cấu hình Firebase Web SDK chính thức của dự án physics-lab-smart-2026 (gói Spark).
 * Tuyệt đối không lưu Service Account hoặc khóa bí mật quản trị tại mã nguồn frontend.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyDdt2NUZ_8hydXVO3H7bXLUySDIDCFWX2M',
  authDomain: 'physics-lab-smart-2026.firebaseapp.com',
  projectId: 'physics-lab-smart-2026',
  storageBucket: 'physics-lab-smart-2026.firebasestorage.app',
  messagingSenderId: '28605921531',
  appId: '1:28605921531:web:c2c131dcb7998426bf985e',
} as const;

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseApp: FirebaseApp = app;

export const auth: Auth = getAuth(app);

// Sử dụng Database ID mặc định (default) trên Cloud Firestore của dự án physics-lab-smart-2026
export const db: Firestore = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface FirebaseConnectionDiagnostic {
  sdkInitialized: boolean;
  projectId: string;
  authUid: string | null;
  firestoreStatus: 'ok' | 'permission_denied' | 'offline' | 'error';
  detail: string;
}

/**
 * Kiểm tra kết nối thực tế tới Cloud Firestore (chỉ ghi log console cho kỹ thuật,
 * không hiển thị bảng debug trên giao diện người dùng).
 */
export async function testFirestoreConnection(): Promise<FirebaseConnectionDiagnostic> {
  const base: Omit<FirebaseConnectionDiagnostic, 'firestoreStatus' | 'detail'> = {
    sdkInitialized: getApps().length > 0 && app.options.projectId === FIREBASE_PROJECT_ID,
    projectId: String(app.options.projectId || FIREBASE_PROJECT_ID),
    authUid: auth.currentUser?.uid || null,
  };

  try {
    await getDocFromServer(doc(db, 'systemSettings', 'connection_check'));
    return {
      ...base,
      firestoreStatus: 'ok',
      detail: 'Cloud Firestore phản hồi trực tiếp từ máy chủ.',
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const msg = err instanceof Error ? err.message : String(err);

    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      return {
        ...base,
        firestoreStatus: 'permission_denied',
        detail:
          'Đã kết nối máy chủ Cloud Firestore nhưng bị từ chối bởi Security Rules (permission-denied).',
      };
    }

    if (code === 'unavailable' || msg.includes('client is offline')) {
      console.error('[Firebase] Cloud Firestore offline:', msg);
      return {
        ...base,
        firestoreStatus: 'offline',
        detail: 'Client đang ngoại tuyến hoặc không thể liên lạc tới Cloud Firestore.',
      };
    }

    return {
      ...base,
      firestoreStatus: 'error',
      detail: msg,
    };
  }
}
