export const format = (value, digits = 0) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
export const shortDate = day => day.slice(8) + '/' + day.slice(5, 7);
export const plural = (total, one, many) => `${format(total)} ${total === 1 ? one : many}`;
export const percent = (part, whole) => whole ? Math.round(part / whole * 100) : 0;

export const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
// Calendar days have no time zone: read them in UTC so the weekday never shifts.
export const weekday = day => new Date(day + 'T00:00:00Z').getUTCDay();

// Whole-number axis: every value plotted in the panel is a count.
export function axis(peak) {
  let step = 1;
  for (let power = 1; ; power *= 10) {
    step = [1, 2, 5].map(base => base * power).find(value => value * 4 >= peak);
    if (step) break;
  }
  const top = Math.max(1, Math.ceil(peak / step)) * step;
  return Array.from({ length: top / step + 1 }, (_, index) => index * step);
}

// Monotone cubic curve: smooth, but never above or below the real values between two days.
export function smoothPath(points) {
  if (points.length < 2) return points.length ? `M${points[0].join(',')}` : '';
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const [before, after] = [slopes[i - 1], slopes[i]];
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  const round = value => Math.round(value * 100) / 100;
  return points.slice(1).reduce((path, [x, y], i) => {
    const [fromX, fromY] = points[i];
    const third = (x - fromX) / 3;
    return `${path}C${round(fromX + third)},${round(fromY + tangents[i] * third)} ${round(x - third)},${round(y - tangents[i + 1] * third)} ${round(x)},${round(y)}`;
  }, `M${round(points[0][0])},${round(points[0][1])}`);
}

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

// `previous` is null when the API does not send enough days for a fair comparison.
export function comparePeriod(history, days, key) {
  return {
    total: sum(history.slice(-days), key),
    previous: history.length >= days * 2 ? sum(history.slice(-days * 2, -days), key) : null,
  };
}

export function describeChange({ total, previous }) {
  if (previous === null) return '';
  if (total === previous) return 'igual ao período anterior';
  return `${format(Math.abs(total - previous))} a ${total > previous ? 'mais' : 'menos'} que no período anterior`;
}

// Rows are weekdays from Monday; columns are eight blocks of three hours.
export function weeklyRhythm(rows) {
  const grid = Array.from({ length: 7 }, () => Array(8).fill(0));
  for (const { day, blocks } of rows) blocks.forEach((total, block) => { grid[weekday(day)][block] += total; });
  const week = [1, 2, 3, 4, 5, 6, 0].map(day => ({ day: WEEKDAYS[day], blocks: grid[day] }));
  const cells = week.flatMap(({ day, blocks }) => blocks.map((total, block) => ({ day, block, total })));
  const busiest = cells.reduce((best, cell) => cell.total > best.total ? cell : best);
  return { week, busiest, total: cells.reduce((all, cell) => all + cell.total, 0) };
}

const metric = (metrics, label) => metrics.find(item => item.label === label)?.value ?? 0;

export function summarize({ metrics, charts, history, days, rhythm }) {
  const registrations = comparePeriod(history, days, 'registrations');
  const change = describeChange(registrations);
  const lead = `${registrations.total ? plural(registrations.total, 'conta nova', 'contas novas') : 'Nenhuma conta nova'} nos últimos ${days} dias${change && ', ' + change}.`;
  const details = [];
  const peak = history.slice(-days).reduce((best, row) => row.registrations > best.registrations ? row : best);
  if (peak.registrations > 1) details.push(`O dia com mais cadastros foi ${WEEKDAYS[weekday(peak.day)]}, ${shortDate(peak.day)}, com ${format(peak.registrations)}.`);
  if (rhythm?.total >= 10) {
    const { day, block } = rhythm.busiest;
    details.push(`O horário de maior participação é ${day}, das ${block * 3}h às ${block * 3 + 3}h.`);
  }
  const { users, reviewed } = charts;
  if (users) {
    details.push(`Cada conta tem, em média, ${format(metric(metrics, 'Favoritos') / users, 1)} favoritos e ${format(metric(metrics, 'Avaliações') / users, 1)} avaliações.`);
    details.push(users > reviewed ? `${plural(users - reviewed, 'cadastro aguarda', 'cadastros aguardam')} revisão.` : 'Todos os cadastros foram revisados.');
  }
  return { lead, details };
}

export function averageRating(ratings) {
  const votes = ratings.reduce((total, row) => total + row.votes, 0);
  return { votes, average: votes ? ratings.reduce((total, row) => total + row.rating * row.votes, 0) / votes : 0 };
}

export const periodSeries = report => [
  { key: 'registrations', label: 'Cadastros' },
  ...(report ? [{ key: 'comments', label: 'Comentários e respostas' }, { key: 'rounds', label: 'Partidas no Radar Gamer' }] : []),
  { key: 'reviews', label: 'Cadastros revisados' },
];

// Titles come from outside: neutralize what a spreadsheet would run as a formula.
const cell = value => {
  const text = typeof value === 'number' ? format(value, 2).replaceAll('.', '') : String(value).replace(/^[=+\-@\t\r]/, "'$&");
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function reportCsv({ metrics, charts, report, history, days }) {
  const series = periodSeries(report);
  const blocks = [
    [['Indicador', 'Total'], ...metrics.map(({ label, value }) => [label, value]),
      ['Cadastros revisados', charts.reviewed], ['Contas bloqueadas', charts.blocked]],
    [['Data', ...series.map(({ label }) => label)], ...history.slice(-days).map(row => [row.day, ...series.map(({ key }) => row[key])])],
    [['Nota', 'Avaliações'], ...charts.ratings.map(({ rating, votes }) => [rating, votes])],
    ...(report ? [
      [['Jogo', 'Favoritos', 'Avaliações', 'Nota média', 'Comentários', 'Jogando agora'],
        ...report.games.map(game => [game.title, game.favorites, game.ratings, game.average ?? '', game.comments, game.playing])],
      [['Recurso', 'Contas que usam'], ...report.adoption.map(({ label, value }) => [label, value])],
      [['Gênero', 'Favoritos'], ...report.genres.map(({ label, value }) => [label, value])],
      [['Plataforma', 'Jogadores'], ...report.platforms.map(({ label, value }) => [label, value])],
    ] : []),
  ];
  return '\uFEFF' + blocks.map(rows => rows.map(row => row.map(cell).join(';')).join('\r\n')).join('\r\n\r\n');
}
