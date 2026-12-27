import Skeleton from "../../../components/ui/Skeleton";
import Comments from "../components/Comments";
import FavoriteButton from "../components/FavoriteButton";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useGames } from "../hooks/useGames";
import Price from "../components/Price";
import Header from "../../../components/layout/Header";
import EmptyState from "../../../components/ui/EmptyState";
import StarRating from "../components/StarRating";
import { useCatalog } from "../hooks/useCatalog";
import GameImage from "../components/GameImage";
import GenreTags from "../components/GenreTags";
import GameDiscovery from "../components/GameDiscovery";
import ShareButton from "../../../components/ui/ShareButton";
import { isAdultGame } from "../../../../../shared/adultGames.mjs";
import { releaseLabel } from "../model/gameModel";
import "../styles/age-confirmation.css";

export default function Detalhes() {
  const { id } = useParams();
  const { games, rateGame } = useGames();
  const game = games.find((item) => String(item.id) === String(id));
  if (/^igdb-\d+$/.test(id)) return <RemoteDetails key={id} id={id} rateGame={rateGame} />;
  if (!game) {
    return (
      <>
        <meta name="robots" content="noindex" />
        <Header />
        <main id="conteudo" tabIndex={-1}>
          <EmptyState
            glyph="?"
            title="Jogo não encontrado."
            hint="Esse título não está no catálogo."
            action={
              <Link className="btn-details" to="/">
                Voltar ao catálogo
              </Link>
            }
          />
        </main>
      </>
    );
  }

  return <GameEntry key={game.id} game={game} rateGame={rateGame} />;
}

function RemoteDetails({ id, rateGame }) {
  const { games } = useGames();
  const { data, error, loading, retry } = useCatalog(`/api/games/${id}`);
  const game = games.find((item) => item.id === id);
  const notFound = error === "Jogo não encontrado.";
  useEffect(() => {
    document.title = `${data?.title || (notFound ? "Jogo não encontrado" : "Ficha do jogo")} — BuscaGames`;
  }, [data?.title, notFound]);
  if (!data) return <>{notFound && <meta name="robots" content="noindex" />}<Header /><main id="conteudo" tabIndex={-1} className="game-details-page">
    <h1>{notFound ? "Jogo não encontrado" : "Ficha do jogo"}</h1>
    {loading ? <Skeleton variant="details" label="Carregando detalhes..." /> : <div className="game-discovery" role="alert">
      <p>{error}</p>
      {!notFound && <button className="btn-ghost" type="button" onClick={retry}>Tentar novamente</button>}
    </div>}
    <Link className="back-link" to="/">Voltar ao catálogo</Link>
  </main></>;
  return <GameEntry game={{ ...data, rating: game?.rating ?? 0 }} rateGame={rateGame} />;
}

function GameEntry({ game, rateGame }) {
  const [confirmed, setConfirmed] = useState(false);
  const heading = useRef(null);
  const requiresConfirmation = isAdultGame(game) && !confirmed;
  useEffect(() => {
    if (requiresConfirmation) heading.current?.focus({ preventScroll: true });
  }, [requiresConfirmation]);

  if (!requiresConfirmation) return <GameDetails game={game} rateGame={rateGame} />;
  return (
    <>
      <Header />
      <main id="conteudo" tabIndex={-1} className="age-confirmation">
        <section className="age-confirmation-panel" aria-labelledby="age-confirmation-title">
          <h1 id="age-confirmation-title" ref={heading} tabIndex={-1}>Confirme sua idade</h1>
          <p>Para abrir a ficha de <strong>{game.title}</strong>, confirme que você tem 18 anos ou mais.</p>
          <div className="age-confirmation-actions">
            <button type="button" className="btn-details" onClick={() => setConfirmed(true)}>Tenho 18 anos ou mais</button>
            <Link className="btn-ghost" to="/" replace>Voltar ao catálogo</Link>
          </div>
        </section>
      </main>
    </>
  );
}

function GameGallery({ game }) {
  const [previewImage, setPreviewImage] = useState("");
  const thumbnails = useRef(null);
  const images = game.images?.length ? game.images : game.cover ? [game.cover] : [];
  const activeImage = images.includes(previewImage)
    ? previewImage
    : images.includes(game.cover)
      ? game.cover
      : images[0] || "";
  const activeIndex = images.indexOf(activeImage);
  const multipleImages = images.length > 1;

  useEffect(() => {
    const strip = thumbnails.current;
    const selected = strip?.children[activeIndex];
    if (!selected) return;
    const viewport = strip.getBoundingClientRect();
    const thumbnail = selected.getBoundingClientRect();
    if (thumbnail.left < viewport.left || thumbnail.right > viewport.right) {
      const offset = thumbnail.left < viewport.left ? thumbnail.left - viewport.left - 4 : thumbnail.right - viewport.right + 4;
      strip.scrollBy({ left: offset, behavior: "instant" });
    }
  }, [activeIndex]);

  function stepImage(direction) {
    const nextIndex = (activeIndex + direction + images.length) % images.length;
    setPreviewImage(images[nextIndex]);
  }

  return (
    <div className="details-media" role="group" aria-label="Imagens do jogo">
      <div className="details-cover">
        {activeImage ? <>
          <GameImage key={`backdrop-${activeImage}`} className="details-cover-backdrop" src={activeImage} size="cover_small" alt="" />
          <GameImage key={activeImage} className="details-cover-image" src={activeImage} size="1080p" alt={`Imagem de ${game.title}`} />
        </> : (
          <div className="details-cover-empty">Sem imagens</div>
        )}
      </div>
      {multipleImages && <>
        <div className="gallery-controls">
          <p className="gallery-counter" aria-live="polite" aria-atomic="true">Imagem {activeIndex + 1} de {images.length}</p>
          <div className="gallery-steps">
            <button className="btn-ghost gallery-step" type="button" aria-label="Imagem anterior" onClick={() => stepImage(-1)}>
              <span aria-hidden="true">←</span>
            </button>
            <button className="btn-ghost gallery-step" type="button" aria-label="Próxima imagem" onClick={() => stepImage(1)}>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div className="gallery" ref={thumbnails}>
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              aria-label={`Ver imagem ${index + 1} de ${game.title}`}
              aria-pressed={image === activeImage}
              className="gallery-thumb"
              onClick={() => setPreviewImage(image)}
            >
              <GameImage src={image} size="cover_big" alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </>}
    </div>
  );
}

function GameDetails({ game, rateGame }) {
  const comments = useRef(null);
  const heading = useRef(null);
  const { hash } = useLocation();
  const { accountLoading } = useGames();
  const artwork = game.images?.find((image) => image !== game.cover) || game.cover;
  useEffect(() => {
    if (hash === "#comentarios") {
      comments.current?.scrollIntoView();
      comments.current?.focus({ preventScroll: true });
    } else {
      heading.current?.focus({ preventScroll: true });
    }
  }, [hash, game.id]);

  return (
    <>
      <Header />
      <main id="conteudo" tabIndex={-1} className="game-details-page">
        <Link className="back-link" to="/"><span aria-hidden="true">←</span> Voltar ao catálogo</Link>
        <article className="details">
          <header className="details-heading page-masthead">
            {artwork && <GameImage className="details-artwork" src={artwork} size="screenshot_big" alt="" />}
            <h1 className="details-title" ref={heading} tabIndex={-1}>{game.title}</h1>
            <FavoriteButton game={game} />
            <GenreTags game={game} />
            <ShareButton key={game.id} to={`/jogo/${encodeURIComponent(game.id)}`} title={game.title} label="Compartilhar jogo" />
          </header>
          <div className="details-overview">
            <GameGallery game={game} />
            <section className="details-about" aria-labelledby="details-about-title">
              <h2 id="details-about-title">Sobre o jogo</h2>
              <p className="details-summary" lang="pt-BR">{game.summary || (
                game.summaryStatus === "quota" ? "A tradução aguarda a renovação da cota diária. Uma nova tentativa será feita automaticamente." :
                game.summaryStatus === "unavailable" ? "Não foi possível obter a descrição em português agora. O sistema tentará novamente automaticamente." :
                game.summaryPending ? "Descrição em português aguardando processamento automático." : "Descrição ainda não disponibilizada pela fonte."
              )}</p>
            </section>
          </div>
          <div className="details-body">
            <div className="card-modes">
              {game.modes.map((mode) => (
                <span className="mode-chip" key={mode}>
                  {mode}
                </span>
              ))}
            </div>
            <Price game={game} />
            {game.source && <section className="details-facts" aria-labelledby="details-facts-title">
              <h2 id="details-facts-title">Informações da IGDB</h2>
              <p>{game.type} · {releaseLabel(game.releaseDate) || "Data de lançamento não informada"}</p>
              <p>{game.sourceRating == null ? "IGDB: sem nota" : `IGDB: ${game.sourceRating.toFixed(1)}/100 (${game.sourceRatingCount} avaliações)`}</p>
              <p>Empresas: {game.companies?.join(", ") || "Não informadas"}</p>
              <a href={game.sourceUrl} target="_blank" rel="noreferrer">Ver fonte na IGDB</a>
              {game.parentId && <p><Link to={`/jogo/${game.parentId}`}>Ver jogo base</Link></p>}
              {game.relatedIds?.length > 0 && <p>DLCs e expansões: {game.relatedIds.map((related, index) =>
                <Link className="related-game" key={related} to={`/jogo/${related}`}>Conteúdo {index + 1}</Link>)}</p>}
            </section>}
            <StarRating
              disabled={accountLoading}
              label="Sua avaliação"
              name={`details-rating-${game.id}`}
              value={game.rating}
              onChange={(rating) => rateGame(game.id, rating)}
            />
            <section className="details-description-block">
              <h2>Plataformas que rodam o jogo</h2>
              <div className="card-modes">{game.platforms?.length ? game.platforms.map((platform) => <span className="mode-chip" key={platform}>{platform}</span>) : <p>Plataformas não informadas pela fonte.</p>}</div>
            </section>
            <section className="details-description-block">
              <h2>Requisitos mínimos (PC)</h2>
              <p className="details-description" style={{ whiteSpace: "pre-line" }}>{game.pcRequirements || (
                game.platforms?.length && !game.platforms.some((platform) => /PC|Windows|Linux|Mac/i.test(platform)) ? "Não há versão para PC informada no catálogo para este título." :
                game.requirementsStatus === "pending" ? "Os requisitos de PC ainda aguardam consulta à fonte." :
                game.requirementsStatus === "unavailable" ? "A consulta aos requisitos está temporariamente indisponível. Haverá uma nova tentativa automática." :
                "Requisitos mínimos de PC não disponibilizados pela fonte."
              )}</p>
              {game.requirementsSource && <a href={game.requirementsSource} target="_blank" rel="noreferrer">Consultar requisitos na Steam ↗</a>}
            </section>
          </div>
        </article>
        <div id="comentarios" ref={comments} tabIndex={-1} className="game-comments-anchor"><Comments gameId={game.id} /></div>
        {/^igdb-\d+$/.test(game.id) && <GameDiscovery gameId={game.id} />}
      </main>
    </>
  );
}
