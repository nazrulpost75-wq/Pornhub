import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGoogle,
  signOutAdmin,
} from '../firebase/auth';
import {
  checkAdminRoleDoc,
  ensureAdminRoleDoc,
  recordActivityLog,
} from '../firebase/firestore';

export type AdminAuthState =
  | 'loading'
  | 'signed_out'
  | 'denied'
  | 'authorized';

export function useAdmin() {
  const [user, setUser] = useState<User | null>(null);
  const [authState, setAuthState] = useState<AdminAuthState>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const verifyAdminUser = useCallback(async (currentUser: User | null) => {
    setUser(currentUser);
    if (!currentUser) {
      setAuthState('signed_out');
      return;
    }

    if (!currentUser.emailVerified) {
      setAuthState('denied');
      return;
    }

    const isBootstrappedOwner =
      currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    if (isBootstrappedOwner) {
      // Ensure owner's adminRoles record exists without blocking entry if offline momentarily
      void ensureAdminRoleDoc(currentUser.uid, 'superadmin');
      setAuthState('authorized');
      return;
    }

    const hasRole = await checkAdminRoleDoc(currentUser.uid);
    setAuthState(hasRole ? 'authorized' : 'denied');
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      void verifyAdminUser(nextUser);
    });
    return unsubscribe;
  }, [verifyAdminUser]);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const signedInUser = await signInWithGoogle();
      await verifyAdminUser(signedInUser);
      if (
        signedInUser.emailVerified &&
        signedInUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ) {
        void recordActivityLog(
          signedInUser.uid,
          'Admin Sign-In',
          `Authenticated via Google (${signedInUser.email}).`
        );
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      const msg = error instanceof Error ? error.message : 'Sign-in was canceled or failed.';
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized in Firebase Auth yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError(
          'Sign-in popup was blocked by your browser. Allow popups for this site or open /adminriad directly in Chrome or Safari.'
        );
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setAuthError('Network connection required to sign in. Check your internet connection and try again.');
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in window was closed before completing authentication.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }, [verifyAdminUser]);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    await signOutAdmin();
  }, []);

  return {
    user,
    authState,
    authError,
    signingIn,
    signIn: handleSignIn,
    signOut: handleSignOut,
  };
}
