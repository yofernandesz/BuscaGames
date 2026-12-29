import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { communityApi } from '../../../lib/communityApi';
import { isInstalled } from '../hooks/installAvailability';

const loadTutorial = () => import('./InstallTutorial.jsx');
const InstallTutorial = lazy(loadTutorial);
const endpoint = '/api/auth/pwa-install-tutorial';

function canPresent() {
  return document.visibilityState === 'visible' && navigator.onLine && !isInstalled()
    && !document.querySelector('dialog[open]')
    && !document.activeElement?.matches('input, textarea, select, button, a[href], [contenteditable]');
}

export default function InstallOnboarding({ accountId, available }) {
  const [attempt, setAttempt] = useState(null);
  const attempted = useRef(false);

  useEffect(() => {
    if (!accountId || !available || attempted.current || !window.crypto.randomUUID || isInstalled()) return;
    const controller = new AbortController();
    const attemptId = window.crypto.randomUUID();
    let timer;
    let failures = 0;
    function schedule(delay) {
      timer = window.setTimeout(offer, delay);
    }
    function presentWhenReady() {
      if (isInstalled() || controller.signal.aborted) return;
      if (canPresent()) setAttempt(attemptId);
      else timer = window.setTimeout(presentWhenReady, 1800);
    }
    async function offer() {
      if (isInstalled()) return;
      if (!canPresent()) { schedule(1800); return; }
      try {
        await loadTutorial();
        if (controller.signal.aborted) return;
        if (!canPresent()) { schedule(1800); return; }
        const result = await communityApi(endpoint, {
          method: 'PUT', body: { action: 'offer', accountId, attemptId }, signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        attempted.current = true;
        if (result.granted) presentWhenReady();
      } catch (error) {
        if (!controller.signal.aborted && (!error.status || error.status >= 500) && failures++ === 0) schedule(3500);
      }
    }
    schedule(2400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [accountId, available]);

  if (!attempt) return null;
  return <Suspense fallback={null}>
    <InstallTutorial onFinish={async () => {
      const result = await communityApi(endpoint, {
        method: 'PUT', body: { action: 'finish', accountId, attemptId: attempt },
      });
      if (typeof result.seenAt !== 'string') throw new Error('O servidor não confirmou o fechamento.');
      setAttempt(null);
    }} />
  </Suspense>;
}
