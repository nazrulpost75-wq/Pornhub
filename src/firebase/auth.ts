import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth } from './config';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'riadkhan75555555@gmail.com';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}
