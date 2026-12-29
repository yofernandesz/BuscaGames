import { useState } from 'react';
import Skeleton from '../../../components/ui/Skeleton';
import { useCatalog } from '../hooks/useCatalog';
import GameImage from './GameImage';

const gamesPerPage = 12;

// Busca e seleção de jogos do catálogo, compartilhada entre Top 5 e Jogando agora.
export default function GamePicker({ id, selected, limit, busy, searchInput, onToggle, onJump, jumpLabel }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const query = search.trim();
  const params = new URLSearchParams({ q: query, limit: String(gamesPerPage), page: String(page), nameOnly: '1' });
  if (attempt) params.set('retry', String(attempt));
  const catalog = useCatalog(`/api/games?${params}`);
  const pages = Math.ceil((catalog.data?.total ?? 0) / gamesPerPage);

  return <section className="top-five-panel" aria-labelledby={`${id}-results`}>
    <label htmlFor={`${id}-search`}>Buscar jogos pelo nome</label>
    <input ref={searchInput} id={`${id}-search`} type="search" value={search} maxLength={120}
      placeholder="Ex. Hollow Knight" onChange={event => { setPage(1); setSearch(event.target.value); }} />
    <button type="button" className="btn-ghost top-five-jump" onClick={onJump}>{jumpLabel} ({selected.length}/{limit})</button>
    <h2 id={`${id}-results`}>{query ? 'Resultados da busca' : 'Jogos populares'}</h2>
    {catalog.loading ? <Skeleton variant="library" count={4} label="Buscando jogos…" />
      : catalog.error ? <div role="alert"><p>Não foi possível buscar jogos agora.</p>
        <button className="btn-ghost" onClick={() => setAttempt(attempt + 1)}>Tentar novamente</button>
      </div> : catalog.data.games.length === 0 ? <p role="status">Nenhum jogo encontrado. Tente outro nome.</p>
      : <ul className="top-five-picks">
        {catalog.data.games.map(game => {
          const chosen = selected.some(item => item.id === game.id);
          return <li key={game.id}>
            <button type="button" aria-pressed={chosen} aria-label={`Selecionar ${game.title}`}
              disabled={Boolean(busy) || (!chosen && selected.length >= limit)} onClick={() => onToggle(game, chosen)}>
              <span className="top-five-cover"><GameImage src={game.cover} alt="" size="cover_small_2x" loading="lazy" /></span>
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
  </section>;
}
