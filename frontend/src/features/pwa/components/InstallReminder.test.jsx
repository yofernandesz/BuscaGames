import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import InstallReminder from './InstallReminder';

it('mostra o convite após sinal de instalação, adia por 24 horas e oculta no modo instalado', () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  localStorage.clear();
  try {
    const firstVisit = render(<InstallReminder onDismiss={() => {}} />);
    expect(screen.queryByRole('heading', { name: 'Instale o BuscaGames' })).not.toBeInTheDocument();
    fireEvent(window, new Event('beforeinstallprompt', { cancelable: true }));
    expect(screen.getByRole('heading', { name: 'Instale o BuscaGames' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    firstVisit.unmount();
    const nextVisit = render(<InstallReminder onDismiss={() => {}} />);
    expect(screen.queryByRole('heading', { name: 'Instale o BuscaGames' })).not.toBeInTheDocument();
    nextVisit.unmount();
    clock.mockReturnValue(now + 24 * 60 * 60 * 1000);
    render(<InstallReminder onDismiss={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Instale o BuscaGames' })).toBeInTheDocument();
    fireEvent(window, new Event('appinstalled'));
    expect(screen.queryByRole('heading', { name: 'Instale o BuscaGames' })).not.toBeInTheDocument();
  } finally {
    clock.mockRestore();
    localStorage.clear();
  }
});
