import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { APP_SYNC_STAMP } from './buildStamp';
import './index.css';

async function clearBrowserAssetCaches() {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Ignore storage cleanup errors in restricted contexts
  }
}

async function verifyLiveDeploymentSync() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.syncStamp && data.syncStamp !== APP_SYNC_STAMP) {
      const reloadKey = 'meta_sync_reloaded_stamp';
      if (sessionStorage.getItem(reloadKey) === data.syncStamp) {
        return;
      }
      sessionStorage.setItem(reloadKey, data.syncStamp);
      await clearBrowserAssetCaches();
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
      window.location.reload();
    }
  } catch {
    // Offline or unreachable — stay cleanly on cached shell
  }
}

if (import.meta.env.DEV) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
      .catch(() => {});
  }
  void clearBrowserAssetCaches();
} else {
  const previousStamp = localStorage.getItem('meta_cache_sync_stamp');
  if (previousStamp !== APP_SYNC_STAMP) {
    localStorage.setItem('meta_cache_sync_stamp', APP_SYNC_STAMP);
    void clearBrowserAssetCaches();
  }

  const hadController = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);
  if ('serviceWorker' in navigator && hadController) {
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        const reloadKey = 'meta_sw_upgraded_stamp';
        if (sessionStorage.getItem(reloadKey) === APP_SYNC_STAMP) return;
        sessionStorage.setItem(reloadKey, APP_SYNC_STAMP);
        window.location.reload();
      },
      { once: true }
    );
  }

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registration.update().catch(() => {});
      }
    },
  });

  void verifyLiveDeploymentSync();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
