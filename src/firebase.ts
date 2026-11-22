import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  app,
  auth,
  db,
  FIREBASE_PROJECT_ID,
  firebaseApp,
  FirebaseConnectionDiagnostic,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';

export {
  app,
  auth,
  db,
  FIREBASE_PROJECT_ID,
  firebaseApp,
  googleProvider,
  testFirestoreConnection,
};
export type { FirebaseConnectionDiagnostic };

export interface FirebaseAuthResult {
  idToken: string;
  email: string;
  displayName: string;
  uid: string;
  emailVerified: boolean;
  providerIds: string[];
}

function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký tài khoản Firebase.';
    case 'auth/weak-password':
      return 'Mật khẩu phải có tối thiểu 6 ký tự.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/popup-closed-by-user':
      return 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên Google. Vui lòng cho phép popup cho trang này.';
    case 'auth/too-many-requests':
      return 'Thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
    case 'auth/credential-already-in-use':
      return 'Phương thức đăng nhập này đã liên kết với một tài khoản khác.';
    case 'auth/account-exists-with-different-credential':
      return 'Email đã tồn tại với phương thức đăng nhập khác. Hãy đăng nhập phương thức cũ rồi liên kết trong mục Tài khoản.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập này chưa được bật trong Firebase Authentication Console.';
    case 'auth/requires-recent-login':
      return 'Vui lòng đăng nhập lại gần đây trước khi thay đổi liên kết bảo mật.';
    default:
      return err instanceof Error ? err.message : 'Xác thực Firebase không thành công.';
  }
}

async function buildAuthResult(user: User): Promise<FirebaseAuthResult> {
  const idToken = await user.getIdToken();
  return {
    idToken,
    email: (user.email || '').toLowerCase(),
    displayName: user.displayName || user.email || 'Người dùng',
    uid: user.uid,
    emailVerified: Boolean(user.emailVerified),
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

export async function signInWithGoogleFirebase(): Promise<FirebaseAuthResult> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return await buildAuthResult(result.user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signInWithEmailFirebase(
  email: string,
  password: string
): Promise<FirebaseAuthResult> {
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return await buildAuthResult(result.user);
  } catch (err) {
    const wrapped = new Error(mapFirebaseAuthError(err)) as Error & { code?: string };
    wrapped.code = getFirebaseErrorCode(err);
    throw wrapped;
  }
}

export async function registerWithEmailFirebase(
  email: string,
  password: string,
  displayName?: string
): Promise<FirebaseAuthResult> {
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName?.trim()) {
      await updateProfile(result.user, { displayName: displayName.trim() });
    }
    return await buildAuthResult(result.user);
  } catch (err) {
    const wrapped = new Error(mapFirebaseAuthError(err)) as Error & { code?: string };
    wrapped.code = getFirebaseErrorCode(err);
    throw wrapped;
  }
}

export async function linkGoogleToCurrentFirebaseUser(): Promise<FirebaseAuthResult> {
  if (!auth.currentUser) {
    throw new Error('Cần đăng nhập Firebase trước khi liên kết tài khoản Google.');
  }
  try {
    const result = await linkWithPopup(auth.currentUser, googleProvider);
    return await buildAuthResult(result.user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function linkEmailPasswordToCurrentFirebaseUser(
  email: string,
  password: string
): Promise<FirebaseAuthResult> {
  if (!auth.currentUser) {
    throw new Error('Cần đăng nhập Firebase trước khi liên kết Email/Mật khẩu.');
  }
  try {
    const credential = EmailAuthProvider.credential(email.trim(), password);
    const result = await linkWithCredential(auth.currentUser, credential);
    return await buildAuthResult(result.user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Bỏ qua nếu chưa đăng nhập Firebase
  }
}

export async function verifyFirestoreConnection(): Promise<boolean> {
  const diag = await testFirestoreConnection();
  return diag.firestoreStatus === 'ok' || diag.firestoreStatus === 'permission_denied';
}
