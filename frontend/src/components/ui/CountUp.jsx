import { useLayoutEffect, useRef } from 'react';

const format = value => value.toLocaleString('pt-BR');

// Counts from the previous value; shows the final one at once under reduced motion.
export default function CountUp({ value }) {
  const ref = useRef(null);
  const shown = useRef(0);
  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = value;
    if (from === value || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
    const node = ref.current;
    const started = performance.now();
    let frame;
    const tick = now => {
      const progress = Math.min(1, Math.max(0, now - started) / 700);
      node.textContent = format(Math.round(from + (value - from) * (1 - (1 - progress) ** 4)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    tick(started);
    return () => { cancelAnimationFrame(frame); node.textContent = format(value); };
  }, [value]);
  return <span ref={ref}>{format(value)}</span>;
}
