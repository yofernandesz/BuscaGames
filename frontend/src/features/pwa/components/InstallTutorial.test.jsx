import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import InstallTutorial from './InstallTutorial';
import { installationPlatform } from '../hooks/installAvailability';

test('distingue iPad em modo desktop, Android, Chrome/Edge e navegadores sem instalação nativa', () => {
  expect(installationPlatform({ platform: 'MacIntel', maxTouchPoints: 5, userAgent: 'Safari/600' })).toBe('ios');
  expect(installationPlatform({ platform: '', maxTouchPoints: 0, userAgent: 'Android Chrome/120' })).toBe('android');
  expect(installationPlatform({ platform: '', maxTouchPoints: 0, userAgent: 'Chrome/120 Edg/120' })).toBe('desktop');
  expect(installationPlatform({ platform: '', maxTouchPoints: 0, userAgent: 'Firefox/120' })).toBe('other');
});

test('abre focado, mostra três etapas e preserva o diálogo se a confirmação falhar', async () => {
  const onFinish = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce();
  render(<InstallTutorial onFinish={onFinish} />);
  expect(screen.getByRole('heading', { name: 'Leve o BuscaGames com você.' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Ver como instalar' }));
  expect(screen.getByRole('heading', { name: 'Adicione o BuscaGames ao seu dispositivo' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  expect(screen.queryByRole('button', { name: 'Instalar BuscaGames' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Verifique a conexão');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(2));
});
