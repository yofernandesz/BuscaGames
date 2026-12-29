import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import GameImage from "./GameImage";
import { releaseLabel } from "../model/gameModel";
import "../styles/game-facts.css";

const VISIBLE = 4;

// "The Witcher 3: Wild Hunt - Blood and Wine" reads as "Blood and Wine" on the page of its base game.
function shortTitle(title, base) {
  if (!title.toLowerCase().startsWith(base.toLowerCase())) return title;
  return /^\s*[-–—:]\s*(\S.*)$/.exec(title.slice(base.length))?.[1] || title;
}

function SourceScore({ value, count }) {
  const meter = useRef(null);
  // The bar charges once, when it enters the screen. Without an observer it is already full.
  const [charge, setCharge] = useState(() => typeof IntersectionObserver === "undefined" ? "done" : "waiting");
  useEffect(() => {
    if (charge !== "waiting") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setCharge("done");
    }, { threshold: 1, rootMargin: "0px 0px -12% 0px" });
    observer.observe(meter.current);
    return () => observer.disconnect();
  }, [charge]);

  return (
    <div className="facts-score">
      <p className="facts-score-value">
        <strong>{value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</strong>/100
      </p>
      <div className="facts-meter" ref={meter} data-charge={charge} style={{ "--score": `${value}%` }} aria-hidden="true">
        <span />
      </div>
      <p className="facts-score-count">{count === 1 ? "1 avaliação" : `${count.toLocaleString("pt-BR")} avaliações`}</p>
    </div>
  );
}

function LinkedGame({ game, title = game.title, meta = [game.type, game.year].filter(Boolean).join(" · ") }) {
  return (
    <Link className="facts-linked" to={`/jogo/${game.id}`}>
      {game.cover !== undefined && <span className="facts-linked-cover" aria-hidden="true">
        {game.cover && <GameImage src={game.cover} size="cover_small_2x" alt="" loading="lazy" />}
      </span>}
      <span className="facts-linked-text"><strong>{title}</strong>{meta && <small>{meta}</small>}</span>
      <svg className="facts-linked-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
    </Link>
  );
}

function LinkedList({ games, base }) {
  return <ul className="facts-linked-list">
    {games.map((game) => <li key={game.id}><LinkedGame game={game} title={shortTitle(game.title, base)} /></li>)}
  </ul>;
}

export default function GameFacts({ game }) {
  // An API without the names still sends the IDs: keep the links working during a separate rollout.
  const parent = game.parent ?? (game.parent === undefined && game.parentId ? { id: game.parentId, title: "Ver jogo base" } : null);
  const related = game.related ?? (game.relatedIds || []).map((id, index) => ({ id, title: `Conteúdo ${index + 1}` }));
  // Never hide a single item behind a control that takes the same space.
  const visible = related.length > VISIBLE + 1 ? VISIBLE : related.length;
  const companies = [...new Set(game.companies || [])];

  return (
    <section className="details-facts" aria-labelledby="details-facts-title">
      <header className="facts-header">
        <h2 id="details-facts-title">Informações da IGDB</h2>
        <a href={game.sourceUrl} target="_blank" rel="noreferrer" aria-label="Ver fonte na IGDB (abre em nova aba)">
          Ver fonte <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h9v9M17 7 7 17" /></svg>
        </a>
      </header>
      {game.sourceRating == null
        ? <p>Ainda sem nota na IGDB.</p>
        : <SourceScore value={game.sourceRating} count={game.sourceRatingCount || 0} />}
      <dl className="facts-list">
        <div><dt>Tipo</dt><dd>{game.type}</dd></div>
        <div><dt>Lançamento</dt><dd>{releaseLabel(game.releaseDate) || "Data não informada"}</dd></div>
        <div><dt>Empresas</dt><dd>{companies.length
          ? companies.map((name, index) => <span key={name}><span className="facts-company">{name}{index < companies.length - 1 && ","}</span> </span>)
          : "Não informadas"}</dd></div>
      </dl>
      {parent && <div className="facts-group">
        <h3>Jogo base</h3>
        <LinkedGame game={parent} meta={parent.year} />
      </div>}
      {related.length > 0 && <div className="facts-group">
        <h3>DLCs e expansões <span>{related.length}</span></h3>
        <LinkedList games={related.slice(0, visible)} base={game.title} />
        {related.length > visible && <details className="facts-more">
          <summary>
            <span className="facts-more-closed">Mostrar mais {related.length - visible}</span>
            <span className="facts-more-open">Mostrar menos</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
          </summary>
          <LinkedList games={related.slice(visible)} base={game.title} />
        </details>}
      </div>}
    </section>
  );
}
