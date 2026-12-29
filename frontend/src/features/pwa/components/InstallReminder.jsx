import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { installationPlatform, useInstallAvailability } from '../hooks/installAvailability';

const InstallTutorial = lazy(() => import('./InstallTutorial.jsx'));
const reminderKey = 'buscagames:pwa-install-reminder-until';
const reminderDelay = 24 * 60 * 60 * 1000;
let snoozedInTab = 0;

function isSnoozed() {
  try { return Math.max(snoozedInTab, Number(localStorage.getItem(reminderKey)) || 0) > Date.now(); }
  catch { return snoozedInTab > Date.now(); }
}

export default function InstallReminder({ onDismiss }) {
  const title = useId();
  const { prompt, installed } = useInstallAvailability();
  const [ios] = useState(() => installationPlatform() === 'ios');
  const [snoozed, setSnoozed] = useState(isSnoozed);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    function sync(event) {
      if (event.key === reminderKey || event.key === null) setSnoozed(isSnoozed());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function dismiss() {
    snoozedInTab = Date.now() + reminderDelay;
    try { localStorage.setItem(reminderKey, String(snoozedInTab)); } catch { /* Keep the snooze in this tab. */ }
    setSnoozed(true);
    setShowGuide(false);
    requestAnimationFrame(onDismiss);
  }

  if (!showGuide && (installed || snoozed || (!ios && !prompt))) return null;
  return <section className="pwa-install-reminder" aria-labelledby={title}>
    <img src={`${import.meta.env.BASE_URL}pwa/icon-192.png`} width="48" height="48" alt="" />
    <div>
      <h2 id={title}>Instale o BuscaGames</h2>
      <p>Abra seu catálogo direto da tela inicial.</p>
    </div>
    <div className="pwa-install-reminder-actions">
      <button type="button" className="btn-details" onClick={() => setShowGuide(true)}>Como instalar</button>
      <button type="button" className="btn-ghost" onClick={dismiss}>Agora não</button>
    </div>
    {showGuide && <Suspense fallback={<p role="status">Carregando tutorial…</p>}>
      <InstallTutorial onFinish={dismiss} />
    </Suspense>}
  </section>;
}
