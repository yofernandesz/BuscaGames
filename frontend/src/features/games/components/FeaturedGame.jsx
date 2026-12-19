import { useState } from "react";
import { Link } from "react-router-dom";
import { useCatalog } from "../hooks/useCatalog";
import GameImage from "./GameImage";
import AgeRating from "./AgeRating";

const TRACKS = [
  { title: "Flower In A Hurricane", artist: "Justice, Tame Impala, SZA & King Gizzard & The Lizard Wizard", videoId: "5dPwBWvmcbQ" },
  { title: "Love Is a Long Road", artist: "Tom Petty", videoId: "QdBZY2fkU-0", trailer: "Trailer 1" },
  { title: "Hot Together", artist: "The Pointer Sisters", videoId: "VQRLujxTm3c", trailer: "Trailer 2" },
];

export default function FeaturedGame({ cookiesAccepted = false, onCookieSettings }) {
  const { data } = useCatalog("/api/games/igdb-52189?preview=1");
  const game = data?.id === "igdb-52189" ? data : null;
  const [trackIndex, setTrackIndex] = useState(0);
  const [musicOpen, setMusicOpen] = useState(false);
  const track = TRACKS[trackIndex];
  const videoTitle = track.trailer ? `GTA VI — ${track.trailer}` : track.title;
  const videoUrl = `https://www.youtube.com/watch?v=${track.videoId}`;
  const cover = game?.cover || "https://images.igdb.com/igdb/image/upload/t_cover_big/cocv1v.jpg";
  return <section className="gta-spotlight" aria-label="Destaque da vez: Grand Theft Auto VI">
    <div className="gta-copy">
      <h2 className="gta-award"><span className="gta-award-title">goty</span><span className="gta-award-label">Jogo do Ano</span></h2>
      <p className="gta-location">LEONIDA · VICE CITY</p>
      <h3 className="gta-game-title">Grand Theft Auto <span>VI</span></h3>
      <AgeRating game={game} />
      <p className="gta-tagline">Um golpe que dá errado. Uma conspiração em Leonida.</p>
      <dl className="gta-facts">
        <div>
          <dt>Jason &amp; Lucia</dt>
          <dd>Depois de um golpe fracassado, Jason Duval e Lucia Caminos precisam confiar um no outro para sobreviver.</dd>
        </div>
        <div>
          <dt>Além de Vice City</dt>
          <dd>Leonida vai das ilhas de Leonida Keys aos pântanos de Grassrivers e às trilhas do Monte Kalaga.</dd>
        </div>
        <div>
          <dt>Plataformas anunciadas</dt>
          <dd>PlayStation 5 e Xbox Series X|S.</dd>
        </div>
      </dl>
      <div className="discovery-actions">
        {game ? <Link className="btn-details gta-button" to="/jogo/igdb-52189">Explorar GTA VI ↗</Link>
          : <a className="btn-details gta-button" href="https://www.rockstargames.com/VI" target="_blank" rel="noreferrer">Explorar GTA VI ↗</a>}
        <a className="btn-ghost gta-button" href="#shelf-all">Continuar explorando ↓</a>
      </div>
    </div>
    <div className="gta-media">
      <GameImage className="gta-poster" src={cover} size="1080p" alt="Capa de Grand Theft Auto VI" loading="lazy" />
      <div className="gta-music">
        <h3 className="gta-eyebrow"><label htmlFor="gta-music-track">A trilha do destaque</label></h3>
        <select id="gta-music-track" className="gta-track-select" value={trackIndex} onChange={(event) => {
          setTrackIndex(Number(event.target.value));
          setMusicOpen(false);
        }}>
          {TRACKS.map(({ title, trailer, videoId }, index) => (
            <option key={videoId} value={index}>{title}{trailer && ` · ${trailer}`}</option>
          ))}
        </select>
        <p>{track.artist}{track.trailer && ` · Faixa do ${track.trailer.toLowerCase()} oficial`}</p>
        <button className="btn-ghost gta-button" type="button" aria-expanded={musicOpen} aria-controls="gta-music-player" onClick={() => setMusicOpen((open) => !open)}>
          {musicOpen ? "Fechar player" : track.trailer ? `Ouvir no ${track.trailer.toLowerCase()}` : "♫ Ouvir a música"}
        </button>
        <div id="gta-music-player">
          {musicOpen && !cookiesAccepted && <div className="music-consent">
            <p>Para carregar o player, aceite os cookies opcionais. Você também pode assistir diretamente no YouTube.</p>
            {onCookieSettings && <button type="button" className="btn-ghost gta-button" onClick={onCookieSettings}>Rever escolha de cookies</button>}
            <a href={videoUrl} target="_blank" rel="noreferrer">Assistir no YouTube ↗</a>
          </div>}
          {musicOpen && cookiesAccepted && <><iframe title={`${videoTitle} — YouTube`} src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=1&playsinline=1`}
            height="220" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            <p>Se o vídeo não iniciar, pressione play. <a href={videoUrl} target="_blank" rel="noreferrer">Assistir no YouTube ↗</a></p></>}
        </div>
      </div>
    </div>
  </section>;
}
