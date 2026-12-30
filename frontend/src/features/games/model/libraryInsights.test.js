import { expect, it } from 'vitest';
import { averageOf, countDecades, countValues, describeLibrary, matchesFacet, valueLabel } from './libraryInsights';

const entry = (title, year, genres, rating = 0, sourceRating = null) =>
  ({ id: title, rating, game: { title, genres, platforms: [], releaseDate: year && `${year}-01-01`, sourceRating } });
const library = [
  entry('A', '1994', ['RPG'], 5, 80), entry('B', '2015', ['RPG', 'Ação'], 5, 80), entry('C', '2017', ['Ação', 'RPG'], 5, 80), { id: 'sem-ficha', rating: 0 },
];

it('mantém décadas vazias no eixo e deixa jogos sem data no fim', () => {
  expect(countDecades(library)).toEqual([
    { value: '1990s', count: 1 }, { value: '2000s', count: 0 }, { value: '2010s', count: 2 }, { value: 'Não informado', count: 1 }]);
  expect(countDecades([])).toEqual([]);
});

it('filtra por ano, por década e por nota zero', () => {
  expect(library.filter(item => matchesFacet(item, 'ano', '2010s'))).toHaveLength(2);
  expect(library.filter(item => matchesFacet(item, 'ano', '2015'))).toHaveLength(1);
  expect(library.filter(item => matchesFacet(item, 'ano', 'Não informado'))).toHaveLength(1);
  expect(library.filter(item => matchesFacet(item, 'nota', '0'))).toHaveLength(1);
  expect(library.filter(item => matchesFacet(item, 'nota', ''))).toHaveLength(4);
  expect(valueLabel('ano', '2010s')).toBe('Anos 2010');
});

it('ordena por quantidade e deixa dados ausentes por último', () => {
  expect(countValues(library, 'genero').map(({ value, count }) => [value, count])).toEqual([['RPG', 3], ['Ação', 2], ['Não informado', 1]]);
  expect(averageOf(library)).toEqual({ rated: 3, average: 5 });
});

it('resume a seleção sem repetir o gênero já filtrado', () => {
  expect(describeLibrary(library)).toEqual({
    lead: 'RPG é o gênero mais presente, em 3 de 4 jogos.',
    details: ['Suas notas ficam, em média, 1 estrela acima das da IGDB.', 'Do mais antigo ao mais novo: A (1994) e C (2017).', '1 jogo ainda espera sua nota.'],
  });
  expect(describeLibrary(library.slice(0, 3), 'RPG').lead).toBe('3 jogos do gênero RPG nesta seleção.');
  expect(describeLibrary(library.slice(0, 1)).details).toEqual([]);
  expect(describeLibrary([]).lead).toBe('Nenhum jogo combina com estes filtros.');
});
