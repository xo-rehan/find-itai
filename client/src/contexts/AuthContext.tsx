import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import { apiRequest } from '../lib/api';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  firebaseReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (params: {
    name: string;
    email: string;
    password: string;
    institution?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  const refreshProfile = useCallback(async () => {
    if (!auth?.currentUser) {
      setProfile(null);
      return;
    }
    try {
      const data = await apiRequest<UserProfile>('/users/profile');
      setProfile(data);
    } catch {
      // Fallback profile derived from Firebase Auth token until backend is reachable
      const u = auth.currentUser;
      setProfile({
        uid: u.uid,
        name: u.displayName || u.email?.split('@')[0] || 'Campus User',
        email: u.email || '',
        photoURL: u.photoURL || undefined,
        role: 'user',
        createdAt: new Date().toISOString()
      });
    }
  }, []);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshProfile();
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const register = async (params: {
    name: string;
    email: string;
    password: string;
    institution?: string;
  }) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    const cred = await createUserWithEmailAndPassword(
      auth,
      params.email.trim(),
      params.password
    );
    await updateProfile(cred.user, { displayName: params.name.trim() });
    // Sync optional institution to backend profile (role cannot be self-assigned)
    try {
      const saved = await apiRequest<UserProfile>('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: params.name.trim(),
          institution: params.institution?.trim() || undefined
        })
      });
      setProfile(saved);
    } catch {
      setProfile({
        uid: cred.user.uid,
        name: params.name.trim(),
        email: cred.user.email || params.email.trim(),
        institution: params.institution?.trim() || undefined,
        role: 'user',
        createdAt: new Date().toISOString()
      });
    }
  };

  const logout = async () => {
    if (!auth) return;
    await signOut(auth);
    setProfile(null);
  };

  const requestPasswordReset = async (email: string) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    await sendPasswordResetEmail(auth, email.trim());
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        firebaseReady: isFirebaseConfigured,
        login,
        register,
        logout,
        requestPasswordReset,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
