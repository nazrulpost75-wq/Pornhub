import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';

const env = import.meta.env;

const rawBucket = (env.VITE_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket || '').trim();
const normalizedBucket = rawBucket.replace(/^gs:\/\//, '').replace(/\/+$/, '');

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || appletConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId,
  storageBucket: normalizedBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || appletConfig.appId,
};

const databaseId = env.VITE_FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId;

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, databaseId);
export const storage = normalizedBucket
  ? getStorage(app, `gs://${normalizedBucket}`)
  : getStorage(app);

let connectionChecked = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('offline')) {
      console.error('Firestore appears offline. Please verify Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

export { firebaseConfig, databaseId };
