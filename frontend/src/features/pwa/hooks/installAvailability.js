import { useSyncExternalStore } from 'react';

const display = window.matchMedia?.('(display-mode: standalone)');
const installedMode = () => Boolean(display?.matches || navigator.standalone);
const listeners = new Set();
let state = { prompt: null, installed: installedMode() };

function publish(patch) {
  state = { ...state, ...patch };
  listeners.forEach(listener => listener());
}

if (import.meta.env.VITE_GITHUB_PAGES !== 'true') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    publish({ prompt: event });
  });
  window.addEventListener('appinstalled', () => publish({ prompt: null, installed: true }));
  display?.addEventListener('change', () => publish({ installed: installedMode() }));
}

export function isInstalled() {
  return state.installed;
}

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useInstallAvailability() {
  return useSyncExternalStore(subscribe, () => state);
}

export async function promptInstall() {
  const event = state.prompt;
  if (!event) return false;
  publish({ prompt: null });
  await event.prompt();
  const choice = await event.userChoice;
  return choice.outcome === 'accepted';
}

export function installationPlatform({
  userAgent = navigator.userAgent, platform = navigator.platform, maxTouchPoints = navigator.maxTouchPoints,
} = {}) {
  if (/iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  if (/(?:Chrome|Edg)\//.test(userAgent) && !/(?:OPR|SamsungBrowser)\//.test(userAgent)) return 'desktop';
  return 'other';
}
