'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { AppUser } from '@/lib/types';
import { ensureUserProfile } from '@/lib/auth-profile';

interface AuthContextType {
  user: User | null;
  profile: AppUser | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  logout: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isCurrent) return;

      setLoading(true);
      setUser(firebaseUser);

      if (firebaseUser) {
        try {
          // Keep auth state and the Firestore profile in sync before protected pages redirect.
          const userProfile = await ensureUserProfile(firebaseUser);
          if (isCurrent) setProfile(userProfile);
        } catch {
          if (isCurrent) setProfile(null);
        }
      } else {
        setProfile(null);
      }

      if (isCurrent) setLoading(false);
    });

    return () => {
      isCurrent = false;
      unsubscribe();
    };
  }, []);

  const logout = async () => {
    await auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
