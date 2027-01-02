import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile as updateAuthProfile,
  type User,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { DEFAULT_PROFILE } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  updateAuthDisplayName: (displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  resendVerification: () => Promise<void>;
  reauthAndDeleteAccount: (password: string, beforeDelete: () => Promise<void>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return unsub;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = displayName?.trim() ?? '';
    if (trimmedName) {
      try {
        await updateAuthProfile(cred.user, { displayName: trimmedName });
      } catch {
        // Non-fatal if profile auth update fails
      }
    }
    if (db) {
      try {
        await setDoc(
          doc(db, 'users', cred.user.uid),
          {
            ...DEFAULT_PROFILE,
            ...(trimmedName ? { displayName: trimmedName } : {}),
            createdAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // DataContext will retry initialization on sign-in
      }
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email failure shouldn't block account creation
    }
  }, []);

  const updateAuthDisplayName = useCallback(async (displayName: string) => {
    if (!auth?.currentUser) return;
    await updateAuthProfile(auth.currentUser, { displayName: displayName.trim() });
    setUser(auth.currentUser);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth?.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
  }, []);

  const reauthAndDeleteAccount = useCallback(
    async (password: string, beforeDelete: () => Promise<void>) => {
      if (!auth?.currentUser || !auth.currentUser.email) {
        throw new Error('No signed-in user.');
      }
      const cred = EmailAuthProvider.credential(auth.currentUser.email, password);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await beforeDelete();
      await deleteUser(auth.currentUser);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured: isFirebaseConfigured,
        signIn,
        signUp,
        updateAuthDisplayName,
        resetPassword,
        signOut,
        resendVerification,
        reauthAndDeleteAccount,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
