import { useState } from "react";
import { Link } from "react-router-dom";
import { useCatalog } from "../hooks/useCatalog";
import { RELEASES, countdown, daysUntil } from "../model/newYear";
import Fireworks from "./Fireworks";
import GameImage from "./GameImage";
import PlayLaterButton from "./PlayLaterButton";
import "../styles/new-year.css";

const coverUrl = (cover) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${cover}.jpg`;
const formatDate = (date, month) => new Date(date).toLocaleDateString("pt-BR", { day: "numeric", month, timeZone: "UTC" });

export default function FeaturedGame({ cookiesAccepted = false, onCookieSettings }) {
  const [selectedId, setSelectedId] = useState(() => (RELEASES.find(({ date }) => daysUntil(date) >= 0) || RELEASES[0]).id);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [salvo, setSalvo] = useState(0);
  const { data } = useCatalog(`/api/games/${selectedId}?preview=1`);
  const releases = RELEASES.map((release) => release.id === data?.id ? { ...release, date: data.releaseDate || release.date } : release);
  const game = releases.find(({ id }) => id === selectedId);
  const videoUrl = `https://www.youtube.com/watch?v=${game.trailer}`;

  return <section className="ny-spotlight" aria-label="Destaque da vez: lançamentos de 2027" data-paused={paused || undefined}>
    <Fireworks paused={paused} salvo={salvo} />
    <div className="ny-head">
      <p className="ny-kicker">Destaque editorial</p>
      <h2 className="ny-title">Feliz <span className="ny-year">2027</span></h2>
      <p className="ny-lead">O ano já começa com seis grandes lançamentos. Escolha um e veja quanto falta.</p>
      <div className="ny-sky-actions">
        <button type="button" className="btn-details ny-button ny-launch" onClick={() => { setPaused(false); setSalvo((count) => count + 1); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 3v5m0 8v5M3 12h5m8 0h5M5.6 5.6l3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6" /></svg>
          Soltar fogos
        </button>
        <button type="button" className="btn-ghost ny-button" onClick={() => setPaused((current) => !current)}>{paused ? "Retomar efeitos" : "Pausar efeitos"}</button>
      </div>
    </div>

    <div className="ny-stage">
      <GameImage key={game.id} className="ny-poster" src={coverUrl(game.cover)} size="720p" alt={`Capa de ${game.title}`} loading="lazy" />
      <div className="ny-info">
        <div aria-live="polite">
          <p className="ny-countdown">{countdown(game.date)}</p>
          <h3>{game.title}</h3>
        </div>
        <p className="ny-pitch">{game.pitch}</p>
        <dl className="ny-facts">
          <div><dt>Lançamento</dt><dd><time dateTime={game.date}>{formatDate(game.date, "long")}</time></dd></div>
          <div><dt>Estúdio</dt><dd>{game.studio}</dd></div>
          <div><dt>Onde jogar</dt><dd>{game.platforms}</dd></div>
        </dl>
        <div className="ny-actions">
          <button type="button" className="btn-details ny-button ny-call" aria-expanded={trailerOpen} aria-controls="ny-trailer" onClick={() => setTrailerOpen((open) => !open)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d={trailerOpen ? "M6 6h12v12H6z" : "M7 4v16l13-8z"} /></svg>
            {trailerOpen ? "Fechar trailer" : "Assistir ao trailer"}
          </button>
          <Link className="btn-ghost ny-button" to={`/jogo/${game.id}`}>Ver ficha do jogo</Link>
          <PlayLaterButton game={game} showLabel />
        </div>
      </div>
      <div id="ny-trailer" className="ny-trailer">
        {trailerOpen && !cookiesAccepted && <div className="music-consent">
          <p>Para carregar o player, aceite os cookies opcionais. Você também pode assistir diretamente no YouTube.</p>
          {onCookieSettings && <button type="button" className="btn-ghost ny-button" onClick={onCookieSettings}>Rever escolha de cookies</button>}
          <a href={videoUrl} target="_blank" rel="noreferrer">Assistir no YouTube ↗</a>
        </div>}
        {trailerOpen && cookiesAccepted && <><iframe title={`Trailer de ${game.title} — YouTube`} src={`https://www.youtube-nocookie.com/embed/${game.trailer}?autoplay=1&playsinline=1`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          <p>Se o vídeo não iniciar, pressione play. <a href={videoUrl} target="_blank" rel="noreferrer">Assistir no YouTube ↗</a></p></>}
      </div>
    </div>

    <ol className="ny-releases" aria-label="Lançamentos de 2027 em ordem de data">
      {releases.map((release) => <li key={release.id}>
        <button type="button" aria-pressed={release.id === selectedId} onClick={() => { setSelectedId(release.id); setTrailerOpen(false); }}>
          <GameImage src={coverUrl(release.cover)} size="cover_big" alt="" loading="lazy" />
          <time dateTime={release.date}>{formatDate(release.date, "short")}</time>
          <span>{release.title}</span>
        </button>
      </li>)}
    </ol>
  </section>;
}
