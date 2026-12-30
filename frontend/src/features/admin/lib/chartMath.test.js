import { expect, test } from 'vitest';
import { axis, comparePeriod, describeChange, reportCsv, smoothPath, summarize, weeklyRhythm } from './chartMath';

const history = Array.from({ length: 30 }, (_, index) => ({ day: `2026-12-${String(index + 1).padStart(2, '0')}`, registrations: index >= 23 ? 2 : 1, reviews: 0 }));
const charts = { history, ratings: [{ rating: 5, votes: 3 }], users: 40, reviewed: 39, blocked: 1 };
const metrics = [{ label: 'Usuários', value: 40 }, { label: 'Avaliações', value: 50 }, { label: 'Favoritos', value: 1200 }];

test('axis uses whole numbers that cover the peak', () => {
  expect(axis(1)).toEqual([0, 1]);
  expect(axis(7)).toEqual([0, 2, 4, 6, 8]);
  expect(axis(12)).toEqual([0, 5, 10, 15]);
  expect(axis(180)).toEqual([0, 50, 100, 150, 200]);
});

test('curve never leaves the range between two days', () => {
  const path = smoothPath([[0, 100], [10, 0], [20, 0], [30, 100]]);
  expect(path.match(/,(-?[\d.]+)/g).every(value => Number(value.slice(1)) >= 0 && Number(value.slice(1)) <= 100)).toBe(true);
  expect(path).not.toContain('NaN');
});

test('periods compare only when the previous one is complete', () => {
  expect(comparePeriod(history, 7, 'registrations')).toEqual({ total: 14, previous: 7 });
  expect(describeChange(comparePeriod(history, 7, 'registrations'))).toBe('7 a mais que no período anterior');
  expect(comparePeriod(history, 30, 'registrations').previous).toBeNull();
  expect(describeChange({ total: 1, previous: 3 })).toBe('2 a menos que no período anterior');
});

test('weekly rhythm keeps calendar weekdays and finds the busiest block', () => {
  // 2026-12-28 is a Monday.
  const { week, busiest, total } = weeklyRhythm([{ day: '2026-12-28', blocks: [0, 0, 0, 0, 0, 0, 0, 4] }, { day: '2026-12-27', blocks: [1, 0, 0, 0, 0, 0, 0, 0] }]);
  expect(week[0]).toEqual({ day: 'segunda', blocks: [0, 0, 0, 0, 0, 0, 0, 4] });
  expect(week[6].blocks[0]).toBe(1);
  expect(busiest).toMatchObject({ day: 'segunda', block: 7 });
  expect(total).toBe(5);
});

test('summary describes the period in sentences', () => {
  const { lead, details } = summarize({ metrics, charts, history, days: 7 });
  expect(lead).toBe('14 contas novas nos últimos 7 dias, 7 a mais que no período anterior.');
  expect(details).toContain('Cada conta tem, em média, 30 favoritos e 1,3 avaliações.');
  expect(details).toContain('1 cadastro aguarda revisão.');
});

test('CSV follows the period and neutralizes formulas in titles', () => {
  const report = { history, genres: [], platforms: [], adoption: [],
    games: [{ title: '=HYPERLINK("x");A', favorites: 1200, ratings: 2, average: 4.5, comments: 0, playing: 0 }] };
  const full = history.map(row => ({ ...row, comments: 0, rounds: 0 }));
  const csv = reportCsv({ metrics, charts, report, history: full, days: 7 });
  expect(csv).toContain('"\'=HYPERLINK(""x"");A";1200;2;4,5;0;0');
  expect(csv).toContain('2026-12-24;2;0;0;0');
  expect(csv).not.toContain('2026-12-23;');
});
