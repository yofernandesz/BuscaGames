import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { axis, format, percent, shortDate, smoothPath, WEEKDAYS, weekday } from '../lib/chartMath';
import '../styles/charts.css';

const colors = ['var(--chart-1)', 'var(--chart-2)'];

// The drawing uses real pixels, so text and strokes keep their size at any width.
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(120, Math.round(entry.contentRect.width))));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export function CountUp({ value }) {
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

export function Switch({ label, options, value, onChange }) {
  return <div className="dash-switch" role="group" aria-label={label}>{options.map(option =>
    <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>;
}

export function TimeChart({ rows, series, label, columns = false, height = 220 }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const clip = useId();
  const ticks = axis(Math.max(1, ...rows.flatMap(row => series.map(({ key }) => row[key]))));
  const top = ticks.at(-1);
  const left = 14 + format(top).length * 8;
  const bottom = height - 26;
  const plot = width - left - 8;
  const band = plot / rows.length;
  const x = index => left + (columns ? band * (index + .5) : 6 + index * (plot - 12) / Math.max(1, rows.length - 1));
  const y = value => bottom - value / top * (bottom - 12);
  const every = Math.ceil(rows.length / Math.max(2, Math.floor(plot / 62)));
  const thickness = Math.min(24, Math.max(1.5, band - Math.max(1, Math.min(2, band * .3))));
  const current = active === null ? null : Math.min(active, rows.length - 1);
  const row = current === null ? null : rows[current];

  function point(event) {
    const offset = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const index = columns ? Math.floor((offset - left) / band) : Math.round((offset - left - 6) / (plot - 12) * (rows.length - 1));
    setActive(Math.max(0, Math.min(rows.length - 1, index)));
  }
  function move(event) {
    const last = rows.length - 1;
    const next = { ArrowLeft: Math.max(0, (current ?? last + 1) - 1), ArrowRight: Math.min(last, (current ?? last - 1) + 1), Home: 0, End: last, Escape: null }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  }

  return <div className="chart" ref={ref} tabIndex={0} role="img" aria-label={label + ' Use as setas para consultar cada dia.'}
    onPointerMove={point} onPointerDown={point} onPointerLeave={event => { if (event.pointerType !== 'touch') setActive(null); }}
    onBlur={() => setActive(null)} onKeyDown={move}>
    <svg aria-hidden="true" width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <defs><clipPath id={clip}><rect className="chart-wipe" width={width} height={height} /></clipPath></defs>
      {ticks.map(tick => <g key={tick}><line className="chart-grid" x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} />
        <text className="chart-tick" x={left - 8} y={y(tick)} dy=".32em" textAnchor="end">{format(tick)}</text></g>)}
      {rows.map(({ day }, index) => (rows.length - 1 - index) % every === 0 &&
        <text className="chart-tick" key={day} x={x(index) + 17 > width ? width : x(index)} y={height - 5} textAnchor={x(index) + 17 > width ? 'end' : 'middle'}>{shortDate(day)}</text>)}
      {current !== null && (columns
        ? <rect className="chart-band" x={x(current) - band / 2} y={12} width={band} height={bottom - 12} />
        : <line className="chart-crosshair" x1={x(current)} x2={x(current)} y1={12} y2={bottom} />)}
      {columns ? <g className="chart-columns">{rows.map((item, index) => {
        const value = item[series[0].key];
        if (!value) return null;
        const start = x(index) - thickness / 2;
        const tip = y(value);
        const radius = Math.min(4, thickness / 2, bottom - tip);
        return <path key={item.day} style={{ '--i': index / rows.length }} className={current === index ? 'is-active' : undefined}
          d={`M${start},${bottom}V${tip + radius}q0,${-radius} ${radius},${-radius}h${thickness - radius * 2}q${radius},0 ${radius},${radius}V${bottom}z`} />;
      })}</g> : <g clipPath={`url(#${clip})`}>{series.map(({ key }, index) => {
        const path = smoothPath(rows.map((item, i) => [x(i), y(item[key])]));
        return <g key={key} style={{ '--series': colors[index] }}>
          {index === 0 && <path className="chart-area" d={`${path}L${x(rows.length - 1)},${bottom}L${x(0)},${bottom}z`} />}
          <path className={'chart-line' + (index ? ' is-dashed' : '')} d={path} />
        </g>;
      })}{series.map(({ key }, index) => <circle className="chart-dot" key={key} style={{ '--series': colors[index] }} r="5"
        cx={x(current ?? rows.length - 1)} cy={y(rows[current ?? rows.length - 1][key])} />)}</g>}
    </svg>
    {row && <div className={'chart-tip' + (x(current) > width / 2 ? ' is-left' : '')} style={{ left: x(current) }}>
      <span>{WEEKDAYS[weekday(row.day)]}, {shortDate(row.day)}</span>
      {series.map(({ key, label: name }, index) => <p key={key} style={{ '--series': colors[index] }}><b>{format(row[key])}</b> {name}</p>)}
    </div>}
    <span className="sr-only" aria-live="polite">{row && `${shortDate(row.day)}: ${series.map(({ key, label: name }) => `${format(row[key])} ${name}`).join(', ')}`}</span>
  </div>;
}

export function DailyTable({ rows, series }) {
  return <details className="dash-details"><summary>Ver valores por dia</summary><div className="dash-daily" tabIndex={0} role="region" aria-label="Valores por dia"><table>
    <thead><tr><th scope="col">Data</th>{series.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
    <tbody>{rows.toReversed().map(row => <tr key={row.day}><th scope="row">{shortDate(row.day)}</th>{series.map(({ key }) => <td key={key}>{format(row[key])}</td>)}</tr>)}</tbody>
  </table></div></details>;
}

export function Gauge({ value, total, label }) {
  const share = percent(value, total);
  return <div className="gauge" role="img" aria-label={`${share}% ${label}`}>
    <svg aria-hidden="true" viewBox="0 0 120 120"><circle className="gauge-track" cx="60" cy="60" r="51" />
      {value > 0 && <circle className="gauge-value" cx="60" cy="60" r="51" pathLength="100" style={{ strokeDasharray: `${value / total * 100} 100` }} />}</svg>
    <b aria-hidden="true">{share}%<small>{label}</small></b>
  </div>;
}

// `share` sets the bar; the text beside it always carries the same information.
export function BarList({ items }) {
  return <dl className="bar-list">{items.map(({ label, note, value, share, name }, index) => <div key={name ?? label} style={{ '--i': index }}>
    <dt aria-label={name}>{label}{note && <small>{note}</small>}</dt><dd><b>{value}</b><span aria-hidden="true"><i style={{ width: share * 100 + '%' }} /></span></dd>
  </div>)}</dl>;
}

export function Heatmap({ week, peak }) {
  return <><div className="heatmap"><table><thead><tr><th scope="col"><span className="sr-only">Dia</span></th>{week[0].blocks.map((_, block) =>
    <th scope="col" key={block}><span className="sr-only">das {block * 3}h às {block * 3 + 3}h</span><span aria-hidden="true">{block * 3}h</span></th>)}</tr></thead>
    <tbody>{week.map(({ day, blocks }) => <tr key={day}><th scope="row"><span className="sr-only">{day}</span><span aria-hidden="true">{day.slice(0, 3)}</span></th>{blocks.map((total, block) => {
      const strength = peak ? total / peak : 0;
      return <td key={block} className={strength > .6 ? 'is-strong' : undefined} style={{ '--strength': Math.round(strength * 100) + '%' }}>{format(total)}</td>;
    })}</tr>)}</tbody></table></div>
    <p className="heatmap-scale" aria-hidden="true">Menos <i /> Mais</p></>;
}

export function PrintOnly({ children }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    window.addEventListener('beforeprint', update);
    return () => window.removeEventListener('beforeprint', update);
  }, []);
  return <p className="print-only">{children} {now.toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}</p>;
}
