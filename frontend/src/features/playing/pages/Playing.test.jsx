import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { platformFamily } from '../model/platform';
import { PlayingSection } from './Playing';

const show = props => render(<MemoryRouter><PlayingSection {...props} /></MemoryRouter>);
const game = { id: 'igdb-1', title: 'Celeste', platforms: ['Nintendo Switch'], platform: 'Nintendo Switch', hours: 1234 };

it('mostra jogo, plataforma e horas, com edição somente para o dono', () => {
  const { unmount } = show({ games: [game], own: true });
  expect(screen.getByText('1.234 horas em 1 jogo em andamento.')).toBeInTheDocument();
  expect(screen.getByText('1.234 horas de jogo')).toHaveClass('sr-only');
  expect(screen.getByText('Nintendo Switch')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Celeste/ })).toHaveAttribute('href', '/jogo/igdb-1');
  expect(screen.getByRole('link', { name: 'Atualizar jogos e horas' })).toHaveAttribute('href', '/jogando-agora');
  unmount();
  show({ games: [game] });
  expect(screen.queryByRole('link', { name: 'Atualizar jogos e horas' })).not.toBeInTheDocument();
});

it('convida o dono e informa o visitante quando não há jogos', () => {
  const { unmount } = show({ games: [], own: true });
  expect(screen.getByRole('link', { name: 'Adicionar jogos' })).toHaveAttribute('href', '/jogando-agora');
  unmount();
  show({ games: [] });
  expect(screen.getByText('Este jogador não informou o que está jogando.')).toBeInTheDocument();
});

it.each([
  ['PlayStation 5', 'playstation'], ['Xbox Series X|S', 'xbox'], ['Nintendo Switch 2', 'nintendo'],
  ['PC (Windows)', 'computer'], ['iOS', 'mobile'], ['Dreamcast', 'other'],
])('classifica %s', (platform, family) => expect(platformFamily(platform)).toBe(family));
