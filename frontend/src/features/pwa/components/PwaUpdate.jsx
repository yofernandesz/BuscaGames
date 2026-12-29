import { useState, useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

const listeners = new Set();
let pending = false;
let requested = false;
let registration;
const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const activate = import.meta.env.PROD && import.meta.env.VITE_GITHUB_PAGES !== 'true'
  ? registerSW({
    onRegisteredSW(_url, value) {
      registration = value;
      if (!registration) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    },
    onNeedRefresh() {
      pending = true;
      listeners.forEach(listener => listener());
    },
    onNeedReload() {
      // Outra aba pode aplicar a versão enquanto esta ainda tem um formulário aberto.
      if (requested) window.location.reload();
    },
  })
  : null;

export default function PwaUpdate() {
  const available = useSyncExternalStore(subscribe, () => pending);
  const [hidden, setHidden] = useState(false);
  if (!available || hidden) return null;
  return <aside className="pwa-update" aria-label="Atualização do aplicativo">
    <span role="status">Nova versão do BuscaGames disponível.</span>
    <button className="btn-details" type="button" onClick={() => {
      requested = true;
      if (registration && !registration.waiting) window.location.reload();
      else void activate();
    }}>Atualizar agora</button>
    <button className="btn-ghost" type="button" onClick={() => setHidden(true)}>Depois</button>
  </aside>;
}
