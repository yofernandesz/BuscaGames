import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { installationPlatform, promptInstall, useInstallAvailability } from '../hooks/installAvailability';
import '../styles/install.css';

const icons = {
  share: 'M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2',
  add: 'M12 8v8m-4-4h8M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
  menu: 'M5 7h14M5 12h14M5 17h14',
  check: 'm5 12 4 4L19 6',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
};

function Icon({ name }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const instructions = {
  ios: [
    ['share', 'Abra o menu Compartilhar', 'No Safari, toque no botão de compartilhamento. Se estiver em outro navegador, procure a opção equivalente ou abra este link no Safari.'],
    ['add', 'Adicionar à Tela de Início', 'Role pelas ações e selecione essa opção. Se aparecer “Abrir como app”, mantenha ativa e toque em Adicionar.'],
  ],
  android: [
    ['menu', 'Abra o menu do navegador', 'No Chrome ou em um navegador compatível, toque nos três pontos.'],
    ['add', 'Instalar app', 'Escolha “Instalar app” ou “Adicionar à tela inicial”, se a opção estiver disponível, e confirme.'],
  ],
  desktop: [
    ['menu', 'Abra as opções do navegador', 'No Chrome ou Edge, procure o ícone de instalação na barra de endereços ou abra o menu de três pontos.'],
    ['add', 'Instalar o BuscaGames', 'Procure “Instalar página como app” no Chrome ou “Aplicativos” no Edge e confirme.'],
  ],
  other: [
    ['menu', 'Verifique as opções do navegador', 'Procure “Instalar app” ou “Adicionar à tela inicial” no menu.'],
    ['add', 'Continue pelo navegador', 'Se a opção não aparecer, você pode usar o site normalmente ou abrir o link no Chrome, Edge ou Safari compatível.'],
  ],
};

export default function InstallTutorial({ onFinish }) {
  const id = useId();
  const dialog = useRef(null);
  const heading = useRef(null);
  const saving = useRef(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sessionChanged, setSessionChanged] = useState(false);
  const [platform] = useState(() => installationPlatform());
  const { installed, prompt } = useInstallAvailability();
  const canPrompt = Boolean(prompt) && !installed && platform !== 'ios';
  const finalTitle = installed ? 'O BuscaGames já está instalado' : canPrompt ? 'Tudo pronto para instalar' : 'Acesse pelo seu dispositivo';
  const titles = ['Leve o BuscaGames com você.', 'Adicione o BuscaGames ao seu dispositivo', finalTitle];

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    const overflow = document.documentElement.style.overflow;
    element.showModal();
    heading.current.focus({ preventScroll: true });
    document.documentElement.style.overflow = 'hidden';
    return () => {
      element.close();
      document.documentElement.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (dialog.current.open) heading.current.focus({ preventScroll: true });
  }, [step]);

  async function finish(install = false) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (install && !await promptInstall()) return;
      await onFinish();
    } catch (failure) {
      const changed = failure.status === 401 || failure.status === 409;
      setSessionChanged(changed);
      setError(changed
        ? 'A sessão mudou. Recarregue a página para consultar sua conta.'
        : 'Não foi possível concluir agora. Verifique a conexão e tente novamente.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="pwa-tutorial" aria-labelledby={`${id}-title`} onCancel={event => {
    event.preventDefault();
    void finish();
  }}>
    <div className="pwa-tutorial-inner">
      <button className="pwa-close btn-ghost" type="button" aria-label="Fechar tutorial de instalação" aria-disabled={busy} onClick={() => void finish()}>×</button>
      <div key={step} className="pwa-step">
        <p className="pwa-progress"><span>Etapa {step + 1} de 3</span><span aria-hidden="true">{[0, 1, 2].map(index => <i key={index} data-active={index <= step} />)}</span></p>
        <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>{titles[step]}</h2>
        {step === 0 && <>
          <p>Instale o BuscaGames na sua tela inicial e acesse seus jogos favoritos com mais praticidade.</p>
          <div className="pwa-mockup" aria-hidden="true">
            <div className="pwa-phone">
              <span className="pwa-phone-camera" />
              <img src={`${import.meta.env.BASE_URL}pwa/icon-192.png`} width="68" height="68" alt="" />
              <span>BuscaGames</span>
            </div>
          </div>
        </>}
        {step === 1 && <ol className="pwa-instructions">
          {(installed ? [['check', 'Aplicativo instalado', 'Abra o BuscaGames pelo ícone na tela inicial ou na lista de aplicativos.']]
            : canPrompt ? [['add', 'Use a instalação do navegador', 'Na próxima etapa, escolha Instalar BuscaGames e confirme na janela do navegador.']]
              : instructions[platform]).map(([icon, title, description]) => <li key={title}>
            <span className="pwa-instruction-icon"><Icon name={icon} /></span>
            <div><strong>{title}</strong><p>{description}</p></div>
          </li>)}
        </ol>}
        {step === 2 && <p>{installed ? 'Use o ícone do BuscaGames para abrir o aplicativo.'
          : canPrompt ? 'Confirme a instalação no navegador para ter o BuscaGames na sua lista de aplicativos.'
            : platform === 'other' ? 'Você pode acessar este guia novamente nas configurações do perfil.'
              : 'Depois de adicionar, abra o BuscaGames pelo ícone na tela inicial ou na lista de aplicativos.'}</p>}
      </div>
      {error && <p className="pwa-error" role="alert">{error}</p>}
      {busy && <p className="pwa-save-status" role="status">Aguarde…</p>}
      <div className="pwa-actions">
        {sessionChanged && <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>Recarregar página</button>}
        <button type="button" className="btn-ghost" aria-disabled={busy} onClick={() => void finish()}>Agora não</button>
        {step > 0 && <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setStep(step - 1); setError(''); }}>Voltar</button>}
        <button type="button" className="btn-details" aria-disabled={busy} onClick={() => {
          if (saving.current) return;
          if (step < 2) { setStep(step + 1); setError(''); }
          else void finish(canPrompt);
        }}>
          {step === 0 ? 'Ver como instalar' : step === 1 ? 'Continuar' : canPrompt ? 'Instalar BuscaGames' : 'Concluir'}
          {step < 2 && <Icon name="arrow" />}
        </button>
      </div>
    </div>
  </dialog>;
}
