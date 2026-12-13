import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

interface UserProfile {
  role: 'user' | 'admin' | 'superadmin' | 'counter';
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  schoolName?: string;
  phoneNumber?: string;
  bio?: string;
  themeColor?: string;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
}

// UI-only shortcut. Real enforcement is in firestore.rules.
const SUPERADMIN_EMAILS = String(import.meta.env.VITE_SUPERADMIN_EMAILS || '')
  .split(',').map((e: string) => e.trim().toLowerCase()).filter(Boolean);

const AuthContext = createContext<AuthContextType>({ user: null, profile: null, loading: true, refreshProfile: async () => { } });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (currentUser: User) => {
    const email = currentUser.email?.toLowerCase() ?? '';
    const isSuperadmin = SUPERADMIN_EMAILS.includes(email);

    // ── Superadmins: ALWAYS get superadmin role locally, no DB dependency ──
    // This ensures the Admin panel is visible even if the DB update fails.
    if (isSuperadmin) {
      // Set locally immediately so UI unlocks now
      const localProfile: UserProfile = {
        role: 'superadmin',
        email: currentUser.email,
        displayName: currentUser.displayName,
        photoURL: currentUser.photoURL,
      };

      // Try to read existing profile to merge extra fields (like themeColor, schoolName etc.)
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const dbData = userSnap.data() as UserProfile;
          // Merge: keep DB extra fields, but FORCE role to superadmin
          setProfile({ ...dbData, role: 'superadmin' });

          // If DB still has old role, silently try to fix it
          if (dbData.role !== 'superadmin') {
            setDoc(userRef, { role: 'superadmin' }, { merge: true }).catch(() => {
              // Silently ignore — UI already shows superadmin
            });
          }
        } else {
          // First ever login — create document
          setProfile(localProfile);
          setDoc(userRef, localProfile).catch(() => {});
        }
      } catch {
        // DB unreachable — still show as superadmin locally
        setProfile(localProfile);
      }
      return;
    }

    // ── Regular users: fetch from DB ──
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        setProfile(userSnap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          role: 'user',
          email: currentUser.email,
          displayName: currentUser.displayName,
          photoURL: currentUser.photoURL,
        };
        setProfile(newProfile);
        await setDoc(userRef, newProfile);
      }
    } catch (e) {
      console.error('Failed to sync profile with Firestore:', e);
      // Fallback: still show user as logged in
      setProfile({
        role: 'user',
        email: currentUser.email,
        displayName: currentUser.displayName,
        photoURL: currentUser.photoURL,
      });
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        await fetchProfile(currentUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
