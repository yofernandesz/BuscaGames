import { beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { communityApi } from '../../../lib/communityApi';
import Admin from './Admin';

vi.mock('../../../lib/communityApi', () => ({ communityApi: vi.fn() }));
vi.mock('../../games/hooks/useGames', () => ({ useGames: () => ({ googleEnabled: false }) }));

const admin = { id: 1, name: 'Equipe', avatarUrl: null, reviewed: 0 };
const metrics = ['Usuários', 'Jogos no catálogo', 'Comentários', 'Avaliações', 'Favoritos', 'Administradores'].map((label, index) => ({ label, value: index + 10 }));
const days = length => Array.from({ length }, (_, index) => new Date(Date.UTC(2026, 11, 30) - (length - 1 - index) * 86400000).toISOString().slice(0, 10));
const charts = { history: days(30).map(day => ({ day, registrations: 1, reviews: 0 })), ratings: [{ rating: 4, votes: 2 }], users: 10, reviewed: 7, blocked: 1 };
const report = { history: days(180).map(day => ({ day, registrations: 1, reviews: 0, comments: 2, rounds: 0, blocks: [0, 0, 0, 0, 0, 0, 0, 3] })),
  games: [{ id: 'igdb-7', title: 'Hades', cover: '', total: 3, favorites: 2, ratings: 1, average: 5, comments: 0, playing: 0 }],
  genres: [{ label: 'Indie', value: 2 }], platforms: [], adoption: [{ label: 'Favoritar jogos', value: 5 }] };

const open = path => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/:section?" element={<Admin />} /></Routes></MemoryRouter>);
beforeEach(() => { communityApi.mockReset(); });

test('dashboard highlights pending reviews and reads the chart from the keyboard', async () => {
  communityApi.mockResolvedValue({ admin, metrics, charts });
  open('/admin');
  expect(await screen.findByText('3 cadastros aguardam revisão.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Revisar cadastros' })).toHaveAttribute('href', '/admin/verificacoes');
  const chart = screen.getByRole('img', { name: /Cadastros e revisões por dia nos últimos 7 dias/ });
  fireEvent.keyDown(chart, { key: 'ArrowLeft' });
  expect(within(chart).getByText('30/12: 1 Cadastros, 0 Revisões')).toBeInTheDocument();
  fireEvent.keyDown(chart, { key: 'ArrowLeft' });
  expect(within(chart).getByText('29/12: 1 Cadastros, 0 Revisões')).toBeInTheDocument();
});

test('reports apply the period to the summary, charts and CSV', async () => {
  communityApi.mockResolvedValue({ admin, metrics, charts, report });
  open('/admin/relatorios');
  expect(await screen.findByText('30 contas novas nos últimos 30 dias, igual ao período anterior.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Hades' })).toHaveAttribute('href', '/jogo/igdb-7');
  fireEvent.click(screen.getByRole('button', { name: '90 dias' }));
  expect(screen.getByRole('heading', { name: 'Movimento em 90 dias' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Baixar relatório CSV' })).toHaveAttribute('download', 'buscagames-relatorio-90-dias-2026-12-30.csv');
  expect(communityApi).toHaveBeenCalledTimes(1);
});

test('reports use the dashboard history when the API is older', async () => {
  communityApi.mockImplementation(async path => path.startsWith('/api/admin/relatorios') ? { admin, metrics } : { admin, metrics, charts });
  open('/admin/relatorios');
  expect(await screen.findByText('30 contas novas nos últimos 30 dias.')).toBeInTheDocument();
  expect(screen.getByText(/quando a API do BuscaGames for atualizada/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '90 dias' })).not.toBeInTheDocument();
  expect(screen.queryByText('Jogos com mais participação')).not.toBeInTheDocument();
});

test('a failed refresh keeps the data and an expired session returns to sign-in', async () => {
  communityApi.mockResolvedValueOnce({ admin, metrics, charts });
  open('/admin');
  const refresh = await screen.findByRole('button', { name: 'Atualizar dados' });
  communityApi.mockRejectedValueOnce(Object.assign(new Error('Indisponível'), { status: 503 }));
  fireEvent.click(refresh);
  expect(await screen.findByText(/Falha ao atualizar\. Dados das/)).toBeInTheDocument();
  expect(screen.getByText('Cadastros e revisões')).toBeInTheDocument();
  communityApi.mockRejectedValueOnce(Object.assign(new Error('Entre novamente.'), { status: 401 }));
  fireEvent.click(refresh);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Acesso administrativo' })).toBeInTheDocument());
});
