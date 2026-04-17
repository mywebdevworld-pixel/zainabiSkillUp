import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';

// ─────────────────────────────────────────────────────────────────────────────
//  ADMIN CREDENTIALS  (hardcoded – change password before production!)
// ─────────────────────────────────────────────────────────────────────────────
export const ADMIN_USERNAME = 'admin';
export const ADMIN_EMAIL    = 'admin@maktab.app';
export const ADMIN_PASSWORD = 'Admin@Maktab2024';   // ← change this

// Default password for all 50 makatib (admin can reset later)
export const DEFAULT_DARASGAH_PASSWORD = 'Maktab@123';

// ─────────────────────────────────────────────────────────────────────────────
//  50 Pre-defined Maktab accounts
// ─────────────────────────────────────────────────────────────────────────────
const MAKTAB_NAMES = [
  'Malpora', 'Sonpah', 'Budibug', 'Astanpora', 'Chak Tengoo',
  'Hagerpora', 'Babapora', 'Tantraypora', 'Mustafa Nagar', 'Sofipora',
  'Maharajpora', 'Noripora A', 'Kulipora', 'Ahmadpora', 'Joharpora',
  'Agar Dangarpura', 'Noulari Malik Mohalla', 'Tulipora', 'Qumru', 'Hardu Panzu',
  'Gund Khwaja Qasim', 'Krali Dangarpura', 'Aarampora', 'Aechihama', 'Watamagam',
  'Malmuh', 'Iskandarpora', 'Tunjiharen', 'Wanihama', 'Yagipora',
  'Mir Mohalla Hagarpora', 'Noripora Jadeed', 'Malla Buchan', 'Khanpora',
  'Noripora Jafri Mohalla', 'Lahori Chak Bund Nara', 'Malik Mohalla Dangarpura',
  'Shippora', 'Aechihama Dangarpura', 'Kanterbug', 'Nussu',
  'Mohalla Saadat Ahmadpora', 'Kuchaypora', 'Ghome Ali Garh', 'Kanchatipora',
  'Haft Chinar', 'Panches', 'Mir Mohalla Gund', 'Amargarh Shalla Boni', 'Alamdarpora',
];

export const DARASGAH_LIST = MAKTAB_NAMES.map((name) => {
  const username = name.trim().toLowerCase().replace(/\s+/g, '-');
  return {
    id:       username,
    username,
    email:    `${username}@maktab.app`,
    name,
    password: DEFAULT_DARASGAH_PASSWORD,
  };
});

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);         // Firebase user object
  const [userProfile, setUserProfile] = useState(null);  // Firestore profile
  const [loading, setLoading] = useState(true);

  const buildFallbackProfile = (firebaseUser) => {
    const email = (firebaseUser?.email || '').toLowerCase();
    const username = email.endsWith('@maktab.app')
      ? email.replace('@maktab.app', '')
      : email;
    const isAdminUser = username === ADMIN_USERNAME || email === ADMIN_EMAIL;

    return {
      uid: firebaseUser?.uid,
      username: isAdminUser ? ADMIN_USERNAME : username,
      email,
      name: isAdminUser ? 'Admin' : username,
      role: isAdminUser ? 'admin' : 'maktab',
    };
  };

  // Listen for Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        await fetchUserProfile(firebaseUser);
      } else {
        setUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const fetchUserProfile = async (firebaseUser) => {
    try {
      const docRef = doc(db, 'users', firebaseUser.uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setUserProfile(docSnap.data());
      } else {
        setUserProfile(buildFallbackProfile(firebaseUser));
      }
    } catch (err) {
      console.log('Error fetching user profile:', err);
      setUserProfile(buildFallbackProfile(firebaseUser));
    }
  };

  // ───────────────────────────────────────────
  //  LOGIN  (accepts plain username, not email)
  // ───────────────────────────────────────────
  const login = async (username, password) => {
    const trimmed = username.trim().toLowerCase();
    const email =
      trimmed === ADMIN_USERNAME
        ? ADMIN_EMAIL
        : `${trimmed}@maktab.app`;

    const credential = await signInWithEmailAndPassword(auth, email, password);

    try {
      // Ensure profile doc exists for darasgahs
      const profileRef = doc(db, 'users', credential.user.uid);
      const profileSnap = await getDoc(profileRef);
      if (!profileSnap.exists()) {
        const darasgah = DARASGAH_LIST.find((d) => d.username === trimmed);
        await setDoc(profileRef, {
          uid: credential.user.uid,
          username: trimmed,
          email,
          name: darasgah ? darasgah.name : trimmed,
          role: trimmed === ADMIN_USERNAME ? 'admin' : 'maktab',
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      // Do not fail login if Firestore profile read/write is blocked.
      console.log('Profile sync warning during login:', err);
    }

    await fetchUserProfile(credential.user);
    return credential;
  };

  const logout = () => signOut(auth);

  const isAdmin = userProfile?.role === 'admin';
  const isDarasgah = userProfile?.role === 'maktab';

  return (
    <AuthContext.Provider
      value={{ user, userProfile, loading, login, logout, isAdmin, isDarasgah }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
