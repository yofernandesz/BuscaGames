import FavoriteButton from "./FavoriteButton";
import PlayLaterButton from "./PlayLaterButton";
import { Link } from "react-router-dom";
import Price from "./Price";
import { useGames } from "../hooks/useGames";
import StarRating from "./StarRating";
import GameImage from "./GameImage";
import GenreTags from "./GenreTags";
import { releaseLabel } from "../model/gameModel";

function MetricSource({ metric }) {
  const weekly = metric?.kind === "weekly" && metric.measuredAt;
  const steam = metric?.source === "Steam via IGDB";
  if (!metric?.samples && !weekly && !steam) return null;
  return <p className="card-source">
    {Boolean(metric.samples) && <>{metric.samples} {metric.samples === 1 ? "amostra diária" : "amostras diárias"} de interesse<br /></>}
    {steam && <><a href="https://store.steampowered.com/charts/mostplayed" target="_blank" rel="noreferrer">Steam · pico em 24h via IGDB ↗</a><br /></>}
    {(weekly || steam) && <>Coleta: {new Date(metric.measuredAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{metric.stale && " · Atualização pendente"}</>}
  </p>;
}

export default function GameCard({ game, heading: Heading = "h2" }) {
  const { rateGame, accountLoading } = useGames();
  const detailsUrl = `/jogo/${game.id}`;

  return (
    <article className="card">
      <div className="card-cover">
        <Link className="card-cover-link" to={detailsUrl} aria-label={`Abrir ficha de ${game.title}`}>
          {game.cover ? (
            <GameImage src={game.cover} alt={`Capa do jogo ${game.title}`} loading="lazy" />
          ) : (
            <div className="details-cover-empty">Sem capa</div>
          )}
          <span className="card-cover-arrow" aria-hidden="true">↗</span>
        </Link>
        <FavoriteButton game={game} />
        <PlayLaterButton game={game} />
        {game.source && game.sourceRating != null && <span className="card-score" aria-hidden="true">
          {Math.round(game.sourceRating)}<small>IGDB</small>
        </span>}
      </div>
      <div className="card-body">
        <Heading className="card-title">{game.title}</Heading>
        <GenreTags game={game} />
        {game.source && <p className="card-meta">
          <span>{game.type} · {releaseLabel(game.releaseDate) || "Data não informada"}</span>
          <span>{game.platforms?.join(", ") || "Plataformas não informadas"}</span>
          <span>{game.sourceRating == null ? "IGDB: sem nota" : `IGDB: ${game.sourceRating.toFixed(1)}/100 (${game.sourceRatingCount} avaliações)`}</span>
        </p>}
        <div className="card-modes">
          {game.modes.map((mode) => (
            <span className="mode-chip" key={mode}>
              {mode}
            </span>
          ))}
        </div>
        <StarRating
          disabled={accountLoading}
          compact
          label="Sua avaliação"
          name={`card-rating-${game.id}`}
          value={game.rating}
          onChange={(rating) => rateGame(game.id, rating)}
        />
        <Price game={game} />
        <MetricSource metric={game.source ? game.metric : null} />
      </div>
    </article>
  );
}
