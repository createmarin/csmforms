import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { fetchCsmProfile } from '../lib/firestoreService';
import { ADMIN_EMAIL, type CsmProfile } from '../types/forms';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: CsmProfile | null;
  isEmailVerified: boolean;
  isAdmin: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CsmProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const fetched = await fetchCsmProfile(nextUser.uid);
        setProfile(fetched);
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? String(err.code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User dismissed the popup intentionally
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('ポップアップがブロックされました。ブラウザ設定で許可してからお試しください。');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('このドメインはまだ認証許可リストに登録されていません。管理者にお問い合わせください。');
      } else {
        setAuthError('ログインに失敗しました。通信環境をご確認のうえ再度お試しください。');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setProfile(null);
    } catch {
      setAuthError('ログアウトに失敗しました。ページを再読み込みしてお試しください。');
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(() => {
    const isEmailVerified = Boolean(user?.emailVerified);
    const isAdmin = Boolean(
      user &&
        user.emailVerified &&
        (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase(),
    );

    return {
      authReady,
      user,
      profile,
      isEmailVerified,
      isAdmin,
      isSigningIn,
      authError,
      clearAuthError,
      signInWithGoogle,
      signOutUser,
    };
  }, [authReady, user, profile, isSigningIn, authError, clearAuthError, signInWithGoogle, signOutUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
