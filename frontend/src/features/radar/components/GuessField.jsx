import { useEffect, useRef, useState } from 'react';
import { communityApi } from '../../../lib/communityApi';

export default function GuessField({ busy, guessed, onGuess }) {
  const [text, setText] = useState('');
  const [choice, setChoice] = useState(null);
  const [found, setFound] = useState({ query: '', games: [] });
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const query = text.trim();
  const searching = open && !choice && Boolean(query);
  const games = searching ? found.games.filter((game) => !guessed.includes(game.id)) : [];
  const current = games[Math.min(active, games.length - 1)];
  const message = !searching ? '' : found.query !== query ? 'Buscando…'
    : found.error ?? (games.length ? '' : 'Nenhum jogo encontrado. Confira o nome ou tente outro título.');

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      communityApi(`/api/radar/search?${new URLSearchParams({ q: query })}`, { signal: controller.signal })
        .then((data) => { if (!controller.signal.aborted) { setFound({ query, games: data.games }); setActive(0); } })
        .catch((error) => { if (!controller.signal.aborted) setFound({ query, games: [], error: error.message }); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, searching]);

  function choose(game) {
    setChoice(game);
    setText(game.title);
    setOpen(false);
    input.current.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    // A disabled button would stop Enter from choosing the active suggestion.
    if (!choice) { if (current && found.query === query) choose(current); else input.current.focus(); return; }
    if (await onGuess(choice.id)) { setText(''); setChoice(null); }
    input.current?.focus();
  }

  function navigate(event) {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (!games.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    setActive((index) => (Math.min(index, games.length - 1) + (event.key === 'ArrowDown' ? 1 : games.length - 1)) % games.length);
  }

  return <form className="radar-guess" onSubmit={submit} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <label htmlFor="radar-guess">Qual é o jogo?</label>
    <div className="radar-guess-row">
      <div className="radar-combobox">
        <input ref={input} id="radar-guess" type="text" role="combobox" autoComplete="off" autoCapitalize="off" spellCheck="false" enterKeyHint="done"
          maxLength={80} placeholder="Digite o nome ou a sigla" value={text} aria-expanded={games.length > 0} aria-controls="radar-options"
          aria-autocomplete="list" aria-activedescendant={current ? `radar-option-${current.id}` : undefined}
          onChange={(event) => { setText(event.target.value); setChoice(null); setOpen(true); }} onKeyDown={navigate} />
        <ul id="radar-options" role="listbox" aria-label="Sugestões de jogos" hidden={!games.length}>
          {games.map((game) => <li key={game.id} id={`radar-option-${game.id}`} role="option" aria-selected={game === current}
            onMouseDown={(event) => event.preventDefault()} onClick={() => choose(game)}>
            <span>{game.title}</span><small>{game.year ?? 'Sem data'}</small>
          </li>)}
        </ul>
      </div>
      <button className="btn-details" type="submit" aria-disabled={busy || !choice}>Dar palpite</button>
    </div>
    <p className="radar-hint" role="status">{message}</p>
  </form>;
}
