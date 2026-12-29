import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PLAYING_LIMIT, PLAYING_MAX_HOURS, PLAYING_PLATFORMS } from '../../../../../shared/playingPolicy.mjs';
import Skeleton from '../../../components/ui/Skeleton';
import { useCommunityQuery } from '../../../hooks/useCommunityQuery';
import { communityApi } from '../../../lib/communityApi';
import GameImage from '../../games/components/GameImage';
import GamePicker from '../../games/components/GamePicker';
import { useGames } from '../../games/hooks/useGames';
import { platformFamily } from '../model/platform';
import '../../topFive/styles/topFive.css';
import '../styles/playing.css';

const endpoint = '/api/auth/playing';
const formatHours = hours => hours.toLocaleString('pt-BR');

function PlatformIcon({ family }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {family === 'computer' ? <path d="M3 4h18v12H3zM8 20h8M12 16v4" />
      : family === 'mobile' ? <path d="M7 2.5h10v19H7zM11 18.5h2" />
      : <path d="M7.5 7h9c3 0 4 3 4.7 7 .5 3-2 4.3-3.7 2.3L15.5 14h-7l-2 2.3C4.8 18.3 2.3 17 2.8 14 3.5 10 4.5 7 7.5 7ZM8 9v3M6.5 10.5h3M15.5 10.5h.01M17.5 9h.01" />}
  </svg>;
}

// Os dígitos giram como em um horímetro; leitores de tela recebem o valor pronto.
function HourMeter({ hours }) {
  return <p className="playing-hours">
    <span className="sr-only">{formatHours(hours)} {hours === 1 ? 'hora' : 'horas'} de jogo</span>
    <span className="playing-digits" aria-hidden="true">
      {[...formatHours(hours)].map((digit, index) => /\d/.test(digit)
        ? <span className="playing-digit" key={index} style={{ '--digit': digit, '--turn': index }}><span>{'0123456789'.split('').map(value => <i key={value}>{value}</i>)}</span></span>
        : <span key={index}>{digit}</span>)}
    </span>
    <span aria-hidden="true">{hours === 1 ? 'hora' : 'horas'}</span>
  </p>;
}

export function PlayingSection({ games, own = false }) {
  const heading = useId();
  const section = useRef(null);
  // As animações começam quando a seção aparece na tela, uma única vez.
  const [live, setLive] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (live) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setLive(true); observer.disconnect(); }
    }, { threshold: .15 });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [live]);
  const total = games.reduce((sum, game) => sum + game.hours, 0);
  const longest = Math.max(1, ...games.map(game => game.hours));

  return <section ref={section} className="top-five-section playing-section" aria-labelledby={heading} data-live={live}>
    <header className="top-five-section-head">
      <div>
        <h2 id={heading}>Jogando agora{games.length > 0 && <span className="playing-signal" aria-hidden="true" />}</h2>
        <p>{games.length ? `${formatHours(total)} ${total === 1 ? 'hora' : 'horas'} em ${games.length} ${games.length === 1 ? 'jogo' : 'jogos'} em andamento.` : 'As aventuras em andamento.'}</p>
      </div>
      {own && games.length > 0 && <Link className="btn-ghost" to="/jogando-agora">Atualizar jogos e horas</Link>}
    </header>
    {games.length ? <ul className="playing-deck" data-count={games.length}>
      {games.map((game, index) => {
        const family = platformFamily(game.platform);
        return <li key={game.id} data-family={family} style={{ '--order': index, '--share': game.hours / longest }}>
          <Link to={`/jogo/${game.id}`} className="playing-card">
            <span className="playing-ambient" aria-hidden="true"><GameImage src={game.cover} alt="" size="cover_small_2x" loading="lazy" /></span>
            <span className="top-five-cover"><GameImage src={game.cover} alt={`Capa de ${game.title}`} loading="lazy" /></span>
            <div className="playing-info">
              <span className="playing-platform"><PlatformIcon family={family} /><span className="sr-only">Plataforma: </span>{game.platform}</span>
              <strong>{game.title}</strong>
              <HourMeter hours={game.hours} />
              <span className="playing-gauge" aria-hidden="true"><span /></span>
            </div>
            <span className="playing-equalizer" aria-hidden="true"><i /><i /><i /><i /></span>
          </Link>
        </li>;
      })}
    </ul> : own ? <div className="top-five-invite">
      <p>Qual jogo está ocupando suas noites? Mostre à comunidade.</p>
      <Link className="btn-details" to="/jogando-agora">Adicionar jogos</Link>
    </div> : <p>Este jogador não informou o que está jogando.</p>}
  </section>;
}

function PlayingQuery({ children }) {
  const query = useCommunityQuery(endpoint);
  if (query.loading) return <Skeleton variant="rows" label="Carregando jogos em andamento…" />;
  if (query.error) return <div role="alert"><p>{query.error}</p><button className="btn-ghost" onClick={query.retry}>Tentar novamente</button></div>;
  return children(query.data.games);
}

export function OwnPlaying() {
  const { user } = useGames();
  // O frontend pode ser publicado antes da API.
  if (!user?.playingEnabled) return null;
  return <PlayingQuery>{games => <PlayingSection games={games} own />}</PlayingQuery>;
}

function PlatformSelect({ game, ...props }) {
  const known = [...new Set([...(game.platforms ?? []), ...(game.platform ? [game.platform] : [])])];
  const options = values => values.map(value => <option key={value} value={value}>{value}</option>);
  return <select {...props} value={game.platform}>
    <option value="" disabled>Escolha a plataforma</option>
    {known.length > 0 && <optgroup label="Plataformas do jogo">{options(known)}</optgroup>}
    <optgroup label="Outras plataformas">{options(PLAYING_PLATFORMS.filter(value => !known.includes(value)))}</optgroup>
  </select>;
}

function Editor({ games, onSave, onCancel }) {
  const [selected, setSelected] = useState(() => games.map(game => ({ ...game, hours: String(game.hours) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const searchInput = useRef(null);
  const listHeading = useRef(null);
  const id = useId();
  const field = (kind, game) => `${id}-${kind}-${game.id}`;

  function change(game, values) {
    setInvalid('');
    setError('');
    setSelected(current => current.map(item => item.id === game.id ? { ...item, ...values } : item));
  }

  function toggle(game, chosen) {
    setInvalid('');
    setError('');
    setSelected(current => chosen ? current.filter(item => item.id !== game.id)
      : [...current, { ...game, platform: game.platforms?.length === 1 ? game.platforms[0] : '', hours: '' }]);
    setAnnouncement(`${game.title} foi ${chosen ? 'removido' : 'adicionado. Informe a plataforma e as horas'}.`);
  }

  function reject(target, message) {
    setInvalid(target);
    setError(message);
    document.getElementById(target).focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    for (const game of selected) {
      if (!game.platform) return reject(field('platform', game), `Escolha a plataforma de ${game.title}.`);
      if (!/^\d+$/.test(game.hours) || Number(game.hours) > PLAYING_MAX_HOURS) {
        return reject(field('hours', game), `Informe as horas de ${game.title} com um número inteiro de 0 a ${formatHours(PLAYING_MAX_HOURS)}.`);
      }
    }
    setBusy(true);
    setError('');
    try { await onSave(selected.map(({ id, platform, hours }) => ({ id, platform, hours: Number(hours) }))); }
    catch (failure) { setError(failure.message); setBusy(false); }
  }

  return <div className="top-five-workspace">
    <GamePicker id="playing" selected={selected} limit={PLAYING_LIMIT} busy={busy} searchInput={searchInput}
      jumpLabel="Ir aos jogos escolhidos" onJump={() => listHeading.current.focus()} onToggle={toggle} />
    <form className="top-five-panel playing-editor" noValidate onSubmit={submit} aria-labelledby="playing-selection">
      <h2 id="playing-selection" tabIndex={-1} ref={listHeading}>Jogando agora</h2>
      <p role="status">{selected.length}/{PLAYING_LIMIT} jogos escolhidos</p>
      <div className="playing-slots" aria-hidden="true">{Array.from({ length: PLAYING_LIMIT }, (_, index) => <span key={index} data-filled={index < selected.length} />)}</div>
      <p className="sr-only" role="status">{announcement}</p>
      {selected.length === 0 && <p className="playing-empty">Escolha um jogo na lista para informar a plataforma e as horas.</p>}
      <ul>
        {selected.map(game => {
          const platform = field('platform', game);
          const hours = field('hours', game);
          return <li key={game.id} data-family={platformFamily(game.platform)}>
            <span className="top-five-cover"><GameImage src={game.cover} alt="" size="cover_small_2x" loading="lazy" /></span>
            <strong>{game.title}</strong>
            <button type="button" className="btn-ghost playing-remove" disabled={busy} aria-label={`Remover ${game.title}`}
              onClick={() => { toggle(game, true); searchInput.current.focus(); }}>×</button>
            <div className="playing-fields">
              <div>
                <label htmlFor={platform}>Plataforma<span className="sr-only"> de {game.title}</span></label>
                <PlatformSelect id={platform} game={game} disabled={busy} aria-invalid={invalid === platform || undefined}
                  aria-describedby={invalid === platform ? `${id}-error` : undefined} onChange={event => change(game, { platform: event.target.value })} />
              </div>
              <div>
                <label htmlFor={hours}>Horas de jogo<span className="sr-only"> em {game.title}</span></label>
                <div className="playing-hours-field">
                  <input id={hours} type="text" inputMode="numeric" maxLength={5} autoComplete="off" placeholder="0" value={game.hours} disabled={busy}
                    aria-invalid={invalid === hours || undefined} aria-describedby={invalid === hours ? `${id}-error` : undefined}
                    onChange={event => change(game, { hours: event.target.value.replace(/\D/g, '') })} />
                  {[1, 10].map(step => <button type="button" className="btn-ghost" key={step} disabled={busy} aria-label={`Somar ${step} ${step === 1 ? 'hora' : 'horas'} em ${game.title}`}
                    onClick={() => change(game, { hours: String(Math.min(PLAYING_MAX_HOURS, Number(game.hours) + step)) })}>+{step}</button>)}
                </div>
              </div>
            </div>
          </li>;
        })}
      </ul>
      {error && <p id={`${id}-error`} className="top-five-error" role="alert">{error}</p>}
      <div className="top-five-actions">
        <button className="btn-details" disabled={busy}>{busy ? 'Salvando…' : 'Salvar jogos'}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  </div>;
}

export default function PlayingPage() {
  const { user, accountLoading, updateUser, requestLogin } = useGames();
  const navigate = useNavigate();
  const heading = useRef(null);
  useEffect(() => {
    if (accountLoading) return;
    document.title = 'Jogando agora — BuscaGames';
    heading.current?.focus({ preventScroll: true });
  }, [accountLoading]);

  async function save(games) {
    try {
      await communityApi(endpoint, { method: 'PUT', body: { games } });
    } catch (error) {
      if (error.status === 401) {
        updateUser(null);
        requestLogin('account', 'Sua sessão expirou. Entre novamente para continuar.');
      }
      throw error;
    }
    navigate('/perfil');
  }

  return <main id="conteudo" tabIndex={-1} className="top-five-page">
    <header className="top-five-masthead">
      <h1 ref={heading} tabIndex={-1}>O que você está jogando?</h1>
      <p>Escolha até cinco jogos e informe a plataforma e as horas de cada um. Tudo aparece no seu perfil público.</p>
    </header>
    {accountLoading ? <Skeleton variant="rows" label="Carregando sua conta…" />
      : !user ? <button className="btn-details" onClick={() => requestLogin()}>Entrar para continuar</button>
      : !user.playingEnabled ? <p role="status">Este recurso está sendo preparado. Volte em breve. <Link to="/perfil">Voltar ao perfil</Link></p>
      : <PlayingQuery>{games => <Editor games={games} onSave={save} onCancel={() => navigate('/perfil')} />}</PlayingQuery>}
  </main>;
}
