import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Skeleton from '../../../components/ui/Skeleton';
import { useCommunityQuery } from '../../../hooks/useCommunityQuery';
import { communityApi } from '../../../lib/communityApi';
import GameImage from '../../games/components/GameImage';
import StarRating from '../../games/components/StarRating';
import { useCatalog } from '../../games/hooks/useCatalog';
import { useGames } from '../../games/hooks/useGames';
import '../styles/topFive.css';

const endpoint = '/api/auth/top-5';
const limit = 5;
const gamesPerPage = 12;

// Largura da capa na vitrine; `auto` usa a medida real nos navegadores compatíveis.
const showcaseSizes = 'auto, (max-width: 440px) 40vw, (max-width: 850px) 28vw, (min-width: 2400px) 340px, (min-width: 1800px) 264px, 210px';

function Cover({ game, decorative = false, sizes }) {
  return <span className="top-five-cover">
    <GameImage src={game.cover} alt={decorative ? '' : `Capa de ${game.title}`} size={sizes ? 'cover_big_2x' : 'cover_small_2x'} sizes={sizes} loading="lazy" />
  </span>;
}

export function TopFiveSection({ games, own = false }) {
  const heading = useId();
  const complete = games.length === limit && games.every(game => game.rating > 0);
  return <section className="top-five-section" aria-labelledby={heading}>
    <header className="top-five-section-head">
      <div>
        <h2 id={heading}>Meu Top 5</h2>
        <p>Os jogos que definem minha história gamer.</p>
      </div>
      {complete && <strong className="top-five-badge">Curador Gamer</strong>}
      {own && games.some(game => !game.rating) && <Link className="btn-ghost" to="/meu-top-5/avaliar">Avaliar meu Top 5</Link>}
      {own && games.length > 0 && <Link className="btn-ghost" to="/meu-top-5">Editar meu Top 5</Link>}
    </header>
    {games.length ? <ol className="top-five-showcase">
      {games.map(game => <li key={game.id} data-position={game.position}>
        <Link to={`/jogo/${game.id}`} className="top-five-game">
          <Cover game={game} sizes={showcaseSizes} />
          <span className="top-five-place">{game.position === 1 && <span aria-hidden="true">♛ </span>}<span aria-hidden="true">{game.position}</span><span className="sr-only">{game.position}º lugar</span></span>
          <div>
            <strong>{game.title}</strong>
            <small>{[game.releaseDate?.slice(0, 4), game.genres?.[0]].filter(Boolean).join(' · ')}</small>
            {game.rating > 0 && <span className="top-five-score">Nota do perfil · {game.rating}/5</span>}
          </div>
        </Link>
      </li>)}
    </ol> : own ? <div className="top-five-invite">
      <p>Sua história gamer começa com seus favoritos. Monte seu Top 5!</p>
      <Link className="btn-details" to="/meu-top-5">Montar meu Top 5</Link>
    </div> : <p>Este jogador ainda não montou seu Top 5.</p>}
  </section>;
}

function TopFiveQuery({ children }) {
  const query = useCommunityQuery(endpoint);
  if (query.loading) return <Skeleton variant="rows" label="Carregando seu Top 5…" />;
  if (query.error) return <div role="alert"><p>{query.error}</p><button className="btn-ghost" onClick={query.retry}>Tentar novamente</button></div>;
  return children(query.data.games);
}

export function OwnTopFive() {
  const { user } = useGames();
  // Allows a frontend rollout ahead of the API deployment.
  if (typeof user?.topFivePending !== 'boolean') return null;
  return <TopFiveQuery>{games => <TopFiveSection games={games} own />}</TopFiveQuery>;
}

function Picker({ games, onboarding, onSave, onExit, onCancel }) {
  const [selected, setSelected] = useState(games);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [attempt, setAttempt] = useState(0);
  const dragged = useRef(null);
  const searchInput = useRef(null);
  const rankingHeading = useRef(null);
  const query = search.trim();
  const params = new URLSearchParams({ q: query, limit: String(gamesPerPage), page: String(page), nameOnly: '1' });
  if (attempt) params.set('retry', String(attempt));
  const catalog = useCatalog(`/api/games?${params}`);
  const pages = Math.ceil((catalog.data?.total ?? 0) / gamesPerPage);

  function move(id, target) {
    const index = selected.findIndex(game => game.id === id);
    if (busy || index < 0 || target < 0 || target >= selected.length || target === index) return;
    const next = [...selected];
    const [game] = next.splice(index, 1);
    next.splice(target, 0, game);
    setSelected(next);
    setAnnouncement(`${game.title} foi para a posição ${target + 1}.`);
  }

  async function perform(action, kind) {
    if (busy) return;
    setBusy(kind);
    setError('');
    try { await action(); }
    catch (error) { setError(error.message); }
    finally { setBusy(''); }
  }

  return <div className="top-five-workspace">
    <section className="top-five-panel" aria-labelledby="top-five-results">
      <label htmlFor="top-five-search">Buscar jogos pelo nome</label>
      <input ref={searchInput} id="top-five-search" type="search" value={search} maxLength={120}
        placeholder="Ex. Hollow Knight" onChange={event => { setPage(1); setSearch(event.target.value); }} />
      <button type="button" className="btn-ghost top-five-jump" onClick={() => rankingHeading.current.focus()}>
        Ir ao ranking ({selected.length}/{limit})
      </button>
      <h2 id="top-five-results">{query ? 'Resultados da busca' : 'Jogos populares'}</h2>
      {catalog.loading ? <Skeleton variant="library" count={4} label="Buscando jogos…" />
        : catalog.error ? <div role="alert"><p>Não foi possível buscar jogos agora.</p>
          <button className="btn-ghost" onClick={() => setAttempt(attempt + 1)}>Tentar novamente</button>
        </div> : catalog.data.games.length === 0 ? <p role="status">Nenhum jogo encontrado. Tente outro nome.</p>
        : <ul className="top-five-picks">
          {catalog.data.games.map(game => {
            const chosen = selected.some(item => item.id === game.id);
            return <li key={game.id}>
              <button type="button" aria-pressed={chosen} aria-label={`Selecionar ${game.title}`}
                disabled={Boolean(busy) || (!chosen && selected.length >= limit)}
                onClick={() => setSelected(current => chosen ? current.filter(item => item.id !== game.id) : [...current, game])}>
                <Cover game={game} decorative />
                <strong>{game.title}</strong>
                <span className="top-five-pick-action" aria-hidden="true">{chosen ? 'Selecionado ✓' : 'Selecionar +'}</span>
              </button>
            </li>;
          })}
        </ul>}
      {!catalog.error && pages > 1 && <nav className="top-five-actions" aria-label="Páginas de jogos">
        <button className="btn-ghost" disabled={page <= 1} onClick={() => { setPage(page - 1); searchInput.current.focus(); }}>Anterior</button>
        <span>Página {page} de {pages}</span>
        <button className="btn-ghost" disabled={page >= pages} onClick={() => { setPage(page + 1); searchInput.current.focus(); }}>Próxima</button>
      </nav>}
    </section>

    <section className="top-five-panel top-five-ranking" aria-labelledby="top-five-ranking">
      <h2 id="top-five-ranking" tabIndex={-1} ref={rankingHeading}>Meu Top 5</h2>
      <p role="status">{selected.length}/{limit} jogos selecionados</p>
      <progress aria-label="Jogos selecionados" value={selected.length} max={limit} />
      <p className="sr-only" role="status">{announcement}</p>
      <ol>
        {Array.from({ length: limit }, (_, index) => ({ index, game: selected[index] })).map(({ index, game }) =>
          <li key={game?.id ?? index} onDragOver={event => { if (dragged.current && game) event.preventDefault(); }}
            onDrop={event => { event.preventDefault(); if (dragged.current) move(dragged.current, index); dragged.current = null; }}>
            <span className="top-five-slot">{index + 1}</span>
            {game ? <>
              <Cover game={game} decorative />
              <strong>{game.title}</strong>
              <div className="top-five-sort">
                <span aria-hidden="true" draggable={!busy}
                  onDragStart={event => { dragged.current = game.id; event.dataTransfer.setData('text/plain', game.id); event.dataTransfer.effectAllowed = 'move'; }}
                  onDragEnd={() => { dragged.current = null; }}>⠿</span>
                <button className="btn-ghost" disabled={Boolean(busy) || index === 0} aria-label={`Subir ${game.title}`} onClick={() => move(game.id, index - 1)}>↑</button>
                <button className="btn-ghost" disabled={Boolean(busy) || index === selected.length - 1} aria-label={`Descer ${game.title}`} onClick={() => move(game.id, index + 1)}>↓</button>
                <button className="btn-ghost" disabled={Boolean(busy)} aria-label={`Remover ${game.title}`} onClick={() => {
                  setSelected(current => current.filter(item => item.id !== game.id));
                  setAnnouncement(`${game.title} foi removido.`);
                  searchInput.current.focus();
                }}>×</button>
              </div>
            </> : <span>Espaço livre</span>}
          </li>
        )}
      </ol>
      {error && <p className="top-five-error" role="alert">{error}</p>}
      <div className="top-five-actions">
        <button className="btn-details" disabled={Boolean(busy) || (onboarding && selected.length !== limit)}
          onClick={() => perform(() => onSave(selected.map(game => game.id)), 'save')}>
          {busy === 'save' ? 'Salvando…' : onboarding ? 'Confirmar meu Top 5' : 'Salvar meu Top 5'}
        </button>
        {onboarding ? <button className="btn-ghost" disabled={Boolean(busy)} onClick={() => perform(onExit, 'exit')}>Sair da conta</button>
          : <button className="btn-ghost" disabled={Boolean(busy)} onClick={onCancel}>Cancelar</button>}
      </div>
    </section>
  </div>;
}

function RatingPrompt({ games }) {
  const { ratings, rateGame, accountError } = useGames();
  const [started, setStarted] = useState(false);
  const rated = games.filter(game => ratings[game.id] > 0).length;
  const complete = rated === limit;
  return <section className="top-five-panel top-five-rating">
    <div className="top-five-rating-progress" data-complete={complete}>
      <p role="status">{complete ? 'Top 5 completamente avaliado!' : `${rated} de ${games.length} jogos avaliados.`}</p>
      {complete && <strong className="top-five-badge">Curador Gamer</strong>}
      <progress aria-label="Jogos avaliados" max={games.length || limit} value={rated} />
    </div>
    {accountError && <p className="top-five-error" role="alert">{accountError}</p>}
    <ol>
      {games.map(game => <li key={game.id}>
        <Cover game={game} decorative />
        <div><strong>{game.title}</strong>
          {started ? <StarRating label={`Sua nota para ${game.title}`} value={ratings[game.id] || 0} onChange={rating => rateGame(game.id, rating)} compact />
            : <p>{ratings[game.id] ? `Sua nota · ${ratings[game.id]}/5` : 'Sem nota'}</p>}</div>
      </li>)}
    </ol>
    <div className="top-five-actions">
      {!started && !complete && games.length > 0 && <button className="btn-details" onClick={() => setStarted(true)}>Avaliar agora</button>}
      <Link to="/perfil" className="btn-ghost">{complete ? 'Ir para meu perfil' : 'Avaliar depois'}</Link>
    </div>
  </section>;
}

export default function TopFivePage({ onboarding = false, rating = false }) {
  const { user, accountLoading, updateUser, finishTopFive, requestLogin } = useGames();
  const navigate = useNavigate();
  const heading = useRef(null);
  const title = onboarding ? 'Todo gamer tem seus favoritos. Quais são os seus?'
    : rating ? 'Seus favoritos merecem uma avaliação!' : 'Edite seu Top 5';
  useEffect(() => {
    if (accountLoading) return;
    document.title = `${title} — BuscaGames`;
    heading.current?.focus({ preventScroll: true });
  }, [accountLoading, title]);

  async function save(gameIds, firstSelection) {
    try {
      await communityApi(endpoint, { method: 'PUT', body: { gameIds } });
    } catch (error) {
      if (error.status === 401) {
        updateUser(null);
        requestLogin('account', 'Sua sessão expirou. Entre novamente para continuar.');
      }
      throw error;
    }
    navigate(onboarding || (firstSelection && gameIds.length) ? '/meu-top-5/avaliar' : '/perfil', { replace: onboarding });
    if (onboarding) finishTopFive(user.id);
  }

  async function exit() {
    await communityApi('/api/auth/logout', { method: 'POST', body: {} });
    updateUser(null);
    navigate('/', { replace: true });
  }

  return <main id="conteudo" tabIndex={-1} className="top-five-page">
    <header className="top-five-masthead">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p>{onboarding ? 'Escolha os cinco jogos que mais marcaram sua história. Mostre à comunidade quem você é no universo dos games.'
        : rating ? 'Compartilhe sua experiência com outros jogadores e ajude a comunidade a descobrir grandes jogos.'
          : 'Organize seus favoritos. A ordem será exibida no seu perfil público.'}</p>
    </header>
    {accountLoading ? <Skeleton variant="rows" label="Carregando sua conta…" />
      : !user ? <button className="btn-details" onClick={() => requestLogin()}>Entrar para continuar</button>
      : onboarding ? <Picker games={[]} onboarding onSave={save} onExit={exit} />
      : <TopFiveQuery>{games => rating ? <RatingPrompt games={games} />
        : <Picker games={games} onSave={ids => save(ids, !games.length)} onCancel={() => navigate('/perfil')} />}</TopFiveQuery>}
  </main>;
}
