import { useState } from "react";
import { Link } from "react-router-dom";
import { EXCLUSIVES } from "../model/exclusives";
import GameImage from "./GameImage";
import "../styles/exclusives.css";

function Covers({ label, games, copy = false }) {
  return <ul aria-label={copy ? undefined : `Exclusivos de ${label}`} aria-hidden={copy || undefined}>
    {games.map(([id, title, cover]) => <li key={id}>
      <Link to={`/jogo/${id}`} tabIndex={copy ? -1 : undefined} draggable={false}>
        <GameImage src={`https://images.igdb.com/igdb/image/upload/t_cover_big/${cover}.jpg`} sizes="12rem" alt={title} loading="lazy" draggable={false} />
        <span className="exclusive-badge" aria-hidden="true">{label}</span>
      </Link>
    </li>)}
  </ul>;
}

export default function ExclusiveGames() {
  const [paused, setPaused] = useState(false);
  return <section className="exclusives" aria-labelledby="exclusives-title" data-paused={paused || undefined}>
    <div className="shelf-heading">
      <h2 id="exclusives-title" className="page-title">Jogos exclusivos</h2>
      <button type="button" className="btn-ghost exclusives-toggle" onClick={() => setPaused((current) => !current)}>{paused ? "Retomar movimento" : "Pausar movimento"}</button>
    </div>
    <p className="shelf-intro">Entre os consoles, só em uma família. Alguns também têm versão para PC.</p>
    {EXCLUSIVES.map(({ family, label, games }) => (
      // Keyboard focus stops the row and scrolls it; leaving puts the loop back at its start.
      <div key={family} className={`exclusives-row is-${family}`} onBlur={(event) => { event.currentTarget.scrollLeft = 0; }}>
        <div className="exclusives-track">
          <Covers label={label} games={games} />
          <Covers label={label} games={games} copy />
        </div>
      </div>
    ))}
  </section>;
}
