import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Header from '../../../components/layout/Header';
import { GamesProvider } from '../../games/context/GamesProvider';
import RadarGamer from './RadarGamer';

const active = (extra = {}) => ({ id: 7, difficulty: 'facil', status: 'active', maxAttempts: 5, missCost: 100, worth: 1000, picture: 'data:image/bmp;base64,QQ==',
  guesses: [], clues: [{ id: 'ano', cost: 100, used: false, value: null }, { id: 'cena', cost: 250, used: false, value: null }], score: null, answer: null, ...extra });
const wrong = { id: 'igdb-1', title: 'Portal', year: 2007, yearHint: 'depois', yearClose: false, correct: false, sameCompany: true, sameFranchise: false,
  genres: [{ name: 'Tiro', match: true }], platforms: [{ name: 'Mac', match: false }] };
const answer = { id: 'igdb-2', title: 'Portal 2', year: 2011, genres: ['Tiro'], cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co2.jpg' };
const stats = { played: 2, wins: 2, streak: 2, bestStreak: 2, bestScore: 945, totalScore: 1700,
  history: [{ id: 'igdb-2', title: 'Portal 2', difficulty: 'facil', won: true, score: 945, attempts: 2, finishedAt: 2 }] };

let replies;
let sent;
beforeEach(() => {
  sent = [];
  replies = { '/api/auth/me': { user: null, radarEnabled: true }, '/api/radar': { round: null, stats: null } };
  vi.stubGlobal('fetch', vi.fn(async (path, options) => {
    const route = path.split('?')[0];
    if (options.method === 'POST') sent.push([route, JSON.parse(options.body)]);
    const reply = replies[route] ?? { status: 404 };
    return { ok: !reply.status, status: reply.status ?? 200, headers: new Headers(), json: async () => { if (reply.status && !reply.error) throw new Error('html'); return reply; } };
  }));
});
afterEach(() => vi.unstubAllGlobals());
const open = () => render(<MemoryRouter><GamesProvider><RadarGamer /></GamesProvider></MemoryRouter>);

it('plays a full round: difficulty, clue, wrong guess, win and share', async () => {
  const writeText = vi.fn().mockResolvedValue();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  open();
  fireEvent.click(await screen.findByRole('radio', { name: /Difícil/ }));
  replies['/api/radar/rounds'] = { round: active(), stats: null };
  fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
  expect(await screen.findByRole('img', { name: /Capa pixelada.*1 de 5/ })).toBeVisible();
  expect(sent[0]).toEqual(['/api/radar/rounds', { difficulty: 'dificil' }]);

  replies['/api/radar/clues'] = { round: active({ worth: 900, clues: [{ id: 'ano', cost: 100, used: true, value: '2011' }] }), stats: null };
  fireEvent.click(screen.getByRole('button', { name: /Ano de lançamento/ }));
  expect(await screen.findByText('2011')).toBeVisible();
  expect(screen.getByText('900 pontos')).toBeVisible();

  replies['/api/radar/search'] = { games: [{ id: 'igdb-1', title: 'Portal', year: 2007 }, { id: 'igdb-2', title: 'Portal 2', year: 2011 }] };
  replies['/api/radar/guesses'] = { round: active({ worth: 800, guesses: [wrong] }), stats: null };
  const input = screen.getByRole('combobox', { name: 'Qual é o jogo?' });
  const submit = screen.getByRole('button', { name: 'Dar palpite' });
  expect(submit).toHaveAttribute('aria-disabled', 'true');
  // Browsers ignore Enter in a form whose submit button is disabled.
  expect(submit).toBeEnabled();
  fireEvent.change(input, { target: { value: 'portal' } });
  fireEvent.click(await screen.findByRole('option', { name: /^Portal 2007$|^Portal2007$/ }));
  fireEvent.click(submit);
  const log = await screen.findByRole('region', { name: 'Seus palpites' });
  expect(within(log).getByText('Depois de 2007')).toBeVisible();
  expect(within(log).getByText('Mesma empresa')).toHaveAttribute('data-match', 'true');
  expect(input).toHaveValue('');

  fireEvent.change(input, { target: { value: 'portal' } });
  const options = await screen.findAllByRole('option');
  expect(options).toHaveLength(1);
  expect(input).toHaveAttribute('aria-activedescendant', 'radar-option-igdb-2');
  fireEvent.submit(input.form);
  expect(input).toHaveValue('Portal 2');
  replies['/api/radar/guesses'] = { round: active({ status: 'won', picture: null, score: 945, guesses: [wrong, { ...wrong, id: 'igdb-2', title: 'Portal 2', correct: true }], answer }), stats };
  fireEvent.submit(input.form);
  expect(await screen.findByRole('heading', { name: 'Novo recorde!' })).toHaveFocus();
  expect(sent.at(-1)).toEqual(['/api/radar/guesses', { roundId: 7, gameId: 'igdb-2' }]);
  expect(screen.getByText(/bônus de 5%/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Ver ficha do jogo' })).toHaveAttribute('href', '/jogo/igdb-2');
  fireEvent.click(screen.getByRole('button', { name: 'Compartilhar resultado' }));
  expect(await screen.findByText('Resultado copiado!')).toBeVisible();
  expect(writeText.mock.calls[0][0]).toMatch(/🟥🟩⬛⬛⬛[\s\S]+945 pontos[\s\S]+\/radar-gamer$/);
  expect(writeText.mock.calls[0][0]).not.toContain('Portal');
});

it('resumes a round, asks before giving up and keeps the round when the API fails', async () => {
  replies['/api/radar'] = { round: active({ guesses: [{ skipped: true }] }), stats };
  open();
  expect(await screen.findByText('Tentativa pulada')).toBeVisible();
  replies['/api/radar/guesses'] = { status: 503, error: 'Serviço indisponível.' };
  fireEvent.click(screen.getByRole('button', { name: 'Pular e deixar mais nítida' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Serviço indisponível.');
  expect(screen.getByRole('combobox')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Desistir' }));
  expect(sent).toHaveLength(1);
  replies['/api/radar/surrender'] = { round: active({ status: 'lost', picture: null, score: 0, answer }), stats: { ...stats, streak: 0 } };
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar e ver resposta' }));
  expect(await screen.findByRole('heading', { name: 'Este escapou do radar' })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Jogar outra' })).toBeEnabled();
});

it('ignores repeated clicks while a guess is being sent', async () => {
  replies['/api/radar'] = { round: active(), stats: null };
  open();
  const skip = await screen.findByRole('button', { name: 'Pular e deixar mais nítida' });
  replies['/api/radar/guesses'] = { round: active({ guesses: [{ skipped: true }] }), stats: null };
  await act(async () => { fireEvent.click(skip); fireEvent.click(skip); });
  expect(sent).toHaveLength(1);
});

it('explains when the API has not received the minigame and hides it from the menu', async () => {
  replies = { '/api/auth/me': { user: null } };
  open();
  expect(await screen.findByRole('heading', { name: 'O Radar Gamer está sendo preparado' })).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Radar Gamer' })).not.toBeInTheDocument();
  replies['/api/radar'] = { round: null, stats: null };
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('button', { name: 'Começar' })).toBeEnabled();
});

it('shows the menu entry when the API announces support', async () => {
  render(<MemoryRouter><GamesProvider><Header /></GamesProvider></MemoryRouter>);
  await waitFor(() => expect(screen.getByRole('link', { name: 'Radar Gamer' })).toHaveAttribute('href', '/radar-gamer'));
});
