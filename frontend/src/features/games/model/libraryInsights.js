import { libraryValues } from './gameModel';

export const UNKNOWN = 'Não informado';
const number = value => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const gamesLabel = total => `${number(total)} ${total === 1 ? 'jogo' : 'jogos'}`;

export const isDecade = value => /^\d{3}0s$/.test(value);
export const decadeOf = year => year === UNKNOWN ? UNKNOWN : `${year.slice(0, 3)}0s`;
export const valueLabel = (field, value) => {
  if (field === 'nota') return value === '0' ? 'Sem nota' : value === '1' ? '1 estrela' : `${value} estrelas`;
  return isDecade(value) ? `Anos ${value.slice(0, 4)}` : value;
};

// The release filter accepts one year ("2017") or a whole decade ("2010s").
export function matchesFacet({ game, rating }, field, value) {
  if (!value) return true;
  if (field === 'nota') return rating === Number(value);
  const values = libraryValues(game, field);
  return field === 'ano' && isDecade(value) ? decadeOf(values[0]) === value : values.includes(value);
}

// Largest first; missing details always close the list.
export function countValues(entries, field) {
  const counts = new Map();
  for (const { game } of entries) for (const value of libraryValues(game, field)) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count }))
    .sort((a, b) => (a.value === UNKNOWN) - (b.value === UNKNOWN) || b.count - a.count || a.value.localeCompare(b.value, 'pt-BR'));
}

// Empty decades stay on the axis: the gap is part of the story.
export function countDecades(entries) {
  const counts = new Map();
  for (const { game } of entries) {
    const decade = decadeOf(libraryValues(game, 'ano')[0]);
    counts.set(decade, (counts.get(decade) || 0) + 1);
  }
  const known = [...counts.keys()].filter(isDecade).map(value => Number(value.slice(0, 4)));
  const rows = [];
  if (known.length) for (let year = Math.min(...known); year <= Math.max(...known); year += 10) rows.push({ value: `${year}s`, count: counts.get(`${year}s`) || 0 });
  if (counts.has(UNKNOWN)) rows.push({ value: UNKNOWN, count: counts.get(UNKNOWN) });
  return rows;
}

export function averageOf(entries) {
  const rated = entries.filter(({ rating }) => rating > 0);
  return { rated: rated.length, average: rated.length ? rated.reduce((sum, entry) => sum + entry.rating, 0) / rated.length : 0 };
}

// `genre` is the active filter: repeating it as the leader would say nothing new.
export function describeLibrary(entries, genre = '') {
  const total = entries.length;
  const genres = countValues(entries, 'genero').filter(({ value }) => value !== UNKNOWN);
  const leaders = genres.filter(({ count }) => count === genres[0].count);
  let lead = `Esta seleção tem ${gamesLabel(total)}.`;
  if (!total) lead = 'Nenhum jogo combina com estes filtros.';
  else if (genre) lead = genre === UNKNOWN ? `${gamesLabel(total)} sem gênero informado.` : `${gamesLabel(total)} do gênero ${genre} nesta seleção.`;
  else if (total > 1 && leaders.length === 1) lead = `${leaders[0].value} é o gênero mais presente, em ${number(leaders[0].count)} de ${gamesLabel(total)}.`;
  else if (total > 1 && leaders.length === 2) lead = `${leaders[0].value} e ${leaders[1].value} dividem a liderança, com ${gamesLabel(leaders[0].count)} cada.`;
  else if (total > 1 && leaders.length > 2) lead = `Esta seleção passa por ${genres.length} gêneros, sem um favorito absoluto.`;

  const details = [];
  const compared = entries.filter(({ game, rating }) => rating > 0 && Number.isFinite(game?.sourceRating));
  if (compared.length >= 3) {
    // IGDB scores go from 0 to 100; the comparison uses the five-star scale.
    const gap = compared.reduce((sum, { game, rating }) => sum + rating - game.sourceRating / 20, 0) / compared.length;
    details.push(Math.abs(gap) < .15 ? 'Suas notas ficam bem próximas das notas da IGDB.'
      : `Suas notas ficam, em média, ${number(Math.abs(gap))} ${Math.abs(gap) < 1.95 ? 'estrela' : 'estrelas'} ${gap > 0 ? 'acima' : 'abaixo'} das da IGDB.`);
  }
  const dated = entries.filter(({ game }) => game?.releaseDate).sort((a, b) => a.game.releaseDate.localeCompare(b.game.releaseDate));
  const [oldest, newest] = [dated[0]?.game, dated.at(-1)?.game];
  if (oldest && oldest.releaseDate.slice(0, 4) !== newest.releaseDate.slice(0, 4)) {
    details.push(`Do mais antigo ao mais novo: ${oldest.title} (${oldest.releaseDate.slice(0, 4)}) e ${newest.title} (${newest.releaseDate.slice(0, 4)}).`);
  }
  const waiting = total - averageOf(entries).rated;
  if (waiting) details.push(`${gamesLabel(waiting)} ainda ${waiting === 1 ? 'espera' : 'esperam'} sua nota.`);
  return { lead, details };
}
