import { useState } from "react";
import CountUp from "../../../components/ui/CountUp";
import Skeleton from "../../../components/ui/Skeleton";
import GameImage from "./GameImage";
import { averageOf, countDecades, countValues, describeLibrary, matchesFacet, UNKNOWN, valueLabel } from "../model/libraryInsights";
import "../styles/library-insights.css";

const FIELDS = { nota: "Minha nota", genero: "Gênero", plataforma: "Plataforma", ano: "Lançamento" };
const SHORT_LIST = 6;
// Above this, each cover would be thinner than a readable slice: the row becomes a plain bar.
const COVER_LIMIT = 40;
const number = (value) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const games = (total) => `${number(total)} ${total === 1 ? "jogo" : "jogos"}`;
const share = (part, whole) => whole ? part / whole * 100 : 0;

function Stars({ value }) {
  return <span className="insights-stars" aria-hidden="true" style={{ "--fill": `${value / 5 * 100}%` }}>★★★★★</span>;
}

// Every row uses the same scale: one cover is one game, so length compares the ratings.
function RatingShelf({ entries, selected, onToggle }) {
  const rows = [5, 4, 3, 2, 1, 0].map((rating) => ({ rating, items: entries.filter((entry) => entry.rating === rating) }));
  const peak = Math.max(1, ...rows.map(({ items }) => items.length));
  return <section className="library-chart rating-shelf" aria-label="Suas notas">
    <h3>Suas notas</h3><p>{peak > COVER_LIMIT ? "Quantos jogos receberam cada nota." : "Cada capa é um jogo."}</p>
    <div className="rating-rows" style={{ "--slot": `min(2.6rem, ${100 / peak}%)` }}>{rows.map(({ rating, items }, index) =>
      <button type="button" key={rating} aria-pressed={selected === String(rating)} disabled={!items.length && selected !== String(rating)}
        aria-label={`Suas notas: ${valueLabel("nota", String(rating))}, ${games(items.length)}`} onClick={() => onToggle("nota", String(rating))} style={{ "--i": index }}>
        <span className="rating-row-label">{rating ? <>{rating} <span className="rating-row-star">★</span></> : "Sem nota"}</span>
        <span className="rating-row-track">{peak > COVER_LIMIT ? <span className="rating-row-bar" style={{ width: `${share(items.length, peak)}%` }} />
          : items.map(({ id, game }) => <span className={`rating-cover${peak > 24 ? " is-slice" : ""}`} key={id} title={game?.title}>
            {game?.cover && <GameImage src={game.cover} size="cover_small_2x" alt="" loading="lazy" />}</span>)}</span>
        <strong>{number(items.length)}</strong>
      </button>)}</div>
  </section>;
}

function Decades({ entries, selected, onToggle }) {
  const rows = countDecades(entries);
  const peak = Math.max(1, ...rows.map(({ count }) => count));
  return <section className="library-chart library-decades" aria-label="Lançamentos">
    <h3>Lançamentos</h3><p>De que década são os jogos.</p>
    {rows.length ? <div className="decade-columns">{rows.map(({ value, count }, index) => {
      const active = selected === value || (value !== UNKNOWN && selected.length === 4 && selected.startsWith(value.slice(0, 3)));
      return <button type="button" key={value} aria-pressed={selected === value} className={active ? "is-active" : undefined} disabled={!count && selected !== value}
        aria-label={`Lançamentos: ${valueLabel("ano", value)}, ${games(count)}`} onClick={() => onToggle("ano", value)} style={{ "--i": index }}>
        <span className="decade-plot"><strong>{number(count)}</strong><i style={{ height: `${share(count, peak)}%` }} /></span>
        <span>{value === UNKNOWN ? "Sem data" : value.slice(0, 4)}</span>
      </button>;
    })}</div> : <p className="library-chart-empty">Sem dados nesta seleção.</p>}
  </section>;
}

function Ranking({ title, hint, field, entries, selected, onToggle }) {
  const [expanded, setExpanded] = useState(false);
  const all = countValues(entries, field);
  const rows = all.filter(({ value }, index) => expanded || index < SHORT_LIST || value === selected);
  const total = entries.length;
  return <section className={`library-chart library-ranking is-${field}`} aria-label={title}>
    <h3>{title}</h3><p>{hint}</p>
    {rows.length ? <div className="ranking-rows">{rows.map(({ value, count }, index) =>
      <button type="button" key={value} aria-pressed={selected === value} aria-label={`${title}: ${value}, ${games(count)}, ${Math.round(share(count, total))}%`}
        className={value === UNKNOWN ? "is-unknown" : undefined} onClick={() => onToggle(field, value)} style={{ "--i": index }}>
        <span className="ranking-label">{value}</span><span className="ranking-value"><small>{Math.round(share(count, total))}%</small><strong>{number(count)}</strong></span>
        <span className="ranking-track"><i style={{ width: `${share(count, total)}%` }} /></span>
      </button>)}</div> : <p className="library-chart-empty">Sem dados nesta seleção.</p>}
    {all.length > SHORT_LIST && <button type="button" className="ranking-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Mostrar menos" : `Ver todos (${all.length})`}</button>}
  </section>;
}

export default function LibraryInsights({ entries, collection, favorites, filters, onFilter, onShowGames, loading }) {
  if (loading) return <Skeleton variant="dashboard" label="Atualizando detalhes dos jogos…" />;
  const { lead, details } = describeLibrary(entries, filters.genero);
  const { rated, average } = averageOf(entries);
  const liked = entries.filter(({ id }) => favorites.includes(id)).length;
  const covers = entries.filter(({ game }) => game?.cover)
    .sort((a, b) => b.rating - a.rating || favorites.includes(b.id) - favorites.includes(a.id)).slice(0, 3);
  const active = Object.keys(FIELDS).filter((field) => filters[field]);
  const toggle = (field, value) => onFilter(field, filters[field] === value ? "" : value);
  // Each chart ignores its own filter, so the other options stay visible for a direct switch.
  const others = (field) => collection.filter((entry) => Object.entries(filters).every(([key, value]) => key === field || matchesFacet(entry, key, value)));
  const chart = (field) => ({ entries: others(field), selected: filters[field], onToggle: toggle });

  return <section className="library-insights" aria-labelledby="insights-title">
    <div className="insights-hero">
      <div><h2 id="insights-title">Seu perfil de jogos</h2><p className="insights-lead">{lead}</p>
        {details.length > 0 && <ul>{details.map((text) => <li key={text}>{text}</li>)}</ul>}</div>
      {covers.length > 0 && <div className="insights-covers" aria-hidden="true">{covers.map(({ id, game }) => <GameImage key={id} src={game.cover} size="cover_big" alt="" />)}</div>}
    </div>
    <dl className="library-metrics">
      <div><dt>Jogos na seleção</dt><dd><CountUp value={entries.length} />{entries.length !== collection.length && <small> de {number(collection.length)}</small>}</dd></div>
      <div><dt>Favoritos na seleção</dt><dd><CountUp value={liked} /></dd><dd className="insights-meter" aria-hidden="true"><i style={{ width: `${share(liked, entries.length)}%` }} /></dd></div>
      <div><dt>Jogos avaliados</dt><dd><CountUp value={rated} /></dd><dd className="insights-meter" aria-hidden="true"><i style={{ width: `${share(rated, entries.length)}%` }} /></dd></div>
      <div><dt>Média das suas notas</dt><dd>{rated ? <>{number(average)}<small> / 5</small></> : "—"}</dd><dd><Stars value={average} /></dd></div>
    </dl>
    <div className={`insights-selection${active.length ? " is-active" : ""}`}>
      {active.length ? <>{active.map((field) => <button type="button" key={field} aria-label={`Remover filtro ${FIELDS[field]}: ${valueLabel(field, filters[field])}`} onClick={() => onFilter(field, "")}>
        {valueLabel(field, filters[field])}<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12 M18 6L6 18" /></svg></button>)}
        {entries.length > 0 && <button type="button" className="insights-show" onClick={onShowGames}>Ir para {entries.length === 1 ? "o jogo" : `os ${number(entries.length)} jogos`}</button>}</>
        : <p>Toque em uma nota, barra ou década para filtrar seus jogos.</p>}
    </div>
    <div className="library-charts">
      <RatingShelf {...chart("nota")} />
      <Decades {...chart("ano")} />
      <Ranking title="Gêneros" hint="Um jogo pode ter mais de um gênero." field="genero" {...chart("genero")} />
      <Ranking title="Plataformas" hint="Onde os jogos estão disponíveis, não onde você jogou." field="plataforma" {...chart("plataforma")} />
    </div>
  </section>;
}
