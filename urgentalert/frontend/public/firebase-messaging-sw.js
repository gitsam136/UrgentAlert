// This file must live at the site root (frontend/public/ -> served at /firebase-messaging-sw.js)
// so the browser can register it as a service worker.
//
// NOTE: Service workers can't read Vite's import.meta.env, so paste the
// SAME Firebase config values here that you put in frontend/.env
// (Firebase Console -> Project Settings -> General -> Your apps -> Web app).
// These are public client config values, safe to ship in a static file.

importScripts('https://www.gstatic.com/firebasejs/10.13.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDOeCOjYNAbDc9EXL4s-tArMiR0SDDF3V8',
  authDomain: 'urgentalert-a185f.firebaseapp.com',
  projectId: 'urgentalert-a185f',
  storageBucket: 'urgentalert-a185f.firebasestorage.app',
  messagingSenderId: '597183554967',
  appId: '1:597183554967:web:1862b9f0fca79f4dd810d2',
});

const messaging = firebase.messaging();

// Shows a native OS notification when a push arrives and the tab is
// NOT focused (background/closed tab case).
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification || {};
  self.registration.showNotification(title || 'UrgentAlert', {
    body: body || 'You have a new emergency blood request.',
    icon: '/urgentalert-icon.png',
    data: payload.data,
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(clients.openWindow(link));
});
