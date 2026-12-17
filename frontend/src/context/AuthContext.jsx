import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile as fbUpdateProfile,
} from 'firebase/auth';
import api, { LOCAL_TOKEN_KEY } from '../services/api';
import { auth, isFirebaseConfigured } from '../services/firebase';

const AuthContext = createContext(null);

function mapFirebaseError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters (8+ with letters and numbers recommended).';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/requires-recent-login':
      return 'Please verify your current password to complete this security action.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setProfile(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      const token = localStorage.getItem(LOCAL_TOKEN_KEY);
      if (!token) {
        setLoading(false);
        return () => {};
      }
      fetchProfile()
        .then((prof) => {
          if (prof) {
            setFirebaseUser({ uid: prof.id, email: prof.email, displayName: prof.name });
          } else {
            localStorage.removeItem(LOCAL_TOKEN_KEY);
          }
        })
        .finally(() => setLoading(false));
      return () => {};
    }
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await fetchProfile();
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [fetchProfile]);

  const register = async ({ name, email, password }) => {
    if (!isFirebaseConfigured || !auth) {
      const { data } = await api.post('/auth/register', {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (data.idToken) {
        localStorage.setItem(LOCAL_TOKEN_KEY, data.idToken);
      }
      setFirebaseUser({ uid: data.user.id, email: data.user.email, displayName: data.user.name });
      setProfile(data.user);
      return data.user;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await fbUpdateProfile(cred.user, { displayName: name.trim() });
      const { data } = await api.post('/auth/register', { name: name.trim(), email: email.trim() });
      setProfile(data.user);
      return data.user;
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const login = async ({ email, password }) => {
    if (!isFirebaseConfigured || !auth) {
      const { data } = await api.post('/auth/login', {
        email: email.trim(),
        password,
      });
      if (data.idToken) {
        localStorage.setItem(LOCAL_TOKEN_KEY, data.idToken);
      }
      setFirebaseUser({ uid: data.user.id, email: data.user.email, displayName: data.user.name });
      setProfile(data.user);
      return data.user;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      const { data } = await api.post('/auth/login', {});
      setProfile(data.user);
      return data.user;
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const logout = async () => {
    try {
      if (auth?.currentUser) {
        await api.post('/auth/logout').catch(() => {});
        await signOut(auth);
      } else if (!isFirebaseConfigured) {
        await api.post('/auth/logout').catch(() => {});
        localStorage.removeItem(LOCAL_TOKEN_KEY);
      }
    } finally {
      setFirebaseUser(null);
      setProfile(null);
    }
  };

  const resetPassword = async (email) => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const updateUserProfile = async (payload) => {
    const { data } = await api.put('/auth/me', payload);
    if (payload.name && auth?.currentUser) {
      await fbUpdateProfile(auth.currentUser, { displayName: payload.name }).catch(() => {});
    }
    setProfile(data.user);
    return data.user;
  };

  const changePassword = async (currentPassword, newPassword) => {
    if (!isFirebaseConfigured || !auth) {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      return;
    }
    if (!auth?.currentUser?.email) throw new Error('No active authenticated user.');
    try {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);
    } catch (err) {
      throw new Error(mapFirebaseError(err));
    }
  };

  const deleteAccount = async () => {
    await api.delete('/auth/me');
    if (auth) {
      await signOut(auth).catch(() => {});
    } else {
      localStorage.removeItem(LOCAL_TOKEN_KEY);
    }
    setFirebaseUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user: firebaseUser,
        profile,
        loading,
        isConfigured: isFirebaseConfigured,
        register,
        login,
        logout,
        resetPassword,
        updateUserProfile,
        changePassword,
        deleteAccount,
        refreshProfile: fetchProfile,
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
