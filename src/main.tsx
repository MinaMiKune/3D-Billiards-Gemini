import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Service worker lifecycle:
// - Inside the Capacitor APK shell all assets are already bundled in the APK. A
//   service worker precache there only holds the previous version after an
//   in-place upgrade, so drop any existing registration/caches and never
//   register again in the native shell.
// - In a regular browser (PWA) register as before, and reload once when a new
//   worker takes control so updates show up immediately instead of on the
//   second launch.
const nativeShell =
  Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  ) || (location.protocol === 'https:' && location.hostname === 'localhost');

if ('serviceWorker' in navigator) {
  if (nativeShell) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((reg) => { void reg.unregister(); }))
      .catch(() => {});
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => keys.forEach((key) => { void caches.delete(key); }))
        .catch(() => {});
    }
  } else {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
