import { Link } from "react-router-dom";
import Skeleton from "../../../components/ui/Skeleton";
import { useCommunityQuery } from "../../../hooks/useCommunityQuery";
import { useGames } from "../hooks/useGames";
import GameImage from "./GameImage";

export default function GameDiscovery({ gameId }) {
  const { revision } = useGames();
  const personal = !gameId;
  const path = personal ? "/api/auth/recommendations" : `/api/games/${gameId}/related`;
  const { data, error, loading, retry } = useCommunityQuery(path, personal ? revision : 0);
  const title = personal ? "Para você" : "Jogos semelhantes";
  if (!personal && data && !data.games?.length) return null;
  return (
    <section className="game-discovery" aria-labelledby="game-discovery-title">
      <h2 id="game-discovery-title">{title}</h2>
      {loading ? <Skeleton variant="rows" count={3} label={`Carregando ${title.toLowerCase()}…`} /> :
        error ? <div role="alert"><p>{error}</p><button className="btn-ghost" onClick={retry}>Tentar novamente</button></div> :
        data?.games?.length ? <>
          <p>{personal ? "Sugestões a partir do seu Top 5, dos favoritos e das suas melhores notas." : "Explore outros títulos dos mesmos gêneros."}</p>
          <ul className="game-discovery-list">
            {data.games.map((game) => (
              <li key={game.id}>
                <Link className="game-discovery-link" to={`/jogo/${game.id}`}>
                  <span className="game-discovery-cover" aria-hidden="true"><GameImage src={game.cover} size="cover_small" alt="" loading="lazy" /></span>
                  <span><strong>{game.title}</strong><small>{game.genre}{game.year ? ` · ${game.year}` : ""}</small></span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </li>
            ))}
          </ul>
        </> : <>
          <p>{data?.hasInterests ? "Você já conhece os jogos que encontramos para seus gêneros favoritos." : "Escolha seus favoritos ou avalie um jogo com 4 ou 5 estrelas para receber sugestões aqui."}</p>
          <Link className="btn-ghost" to="/meu-top-5">Editar meu Top 5</Link>
        </>}
    </section>
  );
}
