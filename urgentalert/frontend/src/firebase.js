import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app = null;
if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
}

/**
 * Asks the browser for notification permission, registers the service
 * worker, and returns an FCM token to save against the donor's profile.
 * Returns null if Firebase isn't configured, permission is denied, or
 * the browser doesn't support push (e.g. Safari on iOS < 16.4).
 */
export async function requestPushToken() {
  if (!isFirebaseConfigured) {
    console.warn('[fcm] Firebase env vars not set - skipping push registration.');
    return null;
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return null;

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    return token || null;
  } catch (err) {
    console.error('[fcm] Failed to get push token:', err);
    return null;
  }
}

/** Foreground message listener - shows a toast-like alert when the tab is open and focused */
export function listenForForegroundPush(onReceive) {
  if (!isFirebaseConfigured) return () => {};
  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => onReceive(payload));
}

export { isFirebaseConfigured };
