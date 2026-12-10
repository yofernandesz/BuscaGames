import Skeleton from "../../../components/ui/Skeleton";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import FeaturedGame from "../components/FeaturedGame";
import { useGames } from "../hooks/useGames";
import { readCatalog, useCatalog } from "../hooks/useCatalog";
import Header from "../../../components/layout/Header";
import EmptyState from "../../../components/ui/EmptyState";
import GameCard from "../components/GameCard";
import GameImage from "../components/GameImage";
import heroArt from "../assets/catalog-hero.webp";
import heroArtMobile from "../assets/catalog-hero-mobile.webp";
import weeklyArt from "../assets/category-weekly.webp";
import trendingArt from "../assets/category-trending.webp";
import retroArt from "../assets/category-retro.webp";
import classicsArt from "../assets/category-classics.webp";
import newArt from "../assets/category-new.webp";
import upcomingArt from "../assets/category-upcoming.webp";

const SHELF_INTROS = {
  weekly: "Descubra os títulos que despertam interesse — índice de visitas da IGDB.",
  trending: "Em alta na Steam — popularidade baseada no pico de jogadores em 24 horas.",
  retro: "Uma viagem pelas gerações que marcaram os videogames.",
  classics: "Grandes jogos que continuam valendo o seu tempo.",
  new: "Novas histórias e mundos que acabaram de chegar.",
  upcoming: "Seu próximo jogo favorito pode estar a caminho.",
};

const CATEGORY_STYLES = {
  weekly: { art: weeklyArt, hint: "Jogos em destaque no índice de interesse da IGDB.", color: "#b89aff", icon: "m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.2l5.9-.9Z" },
  trending: { art: trendingArt, hint: "Os jogos mais jogados na Steam em 24 horas.", color: "#ffac87", icon: "m3 17 6-6 4 4 8-10M15 5h6v6" },
  retro: { art: retroArt, hint: "Redescubra jogos de gerações anteriores.", color: "#7de4da", icon: "M7 7h10l4 4v8h-5l-2-3h-4l-2 3H3v-8ZM7 10v4m-2-2h4m6-1h.01M18 14h.01" },
  classics: { art: classicsArt, hint: "Encontre clássicos de diferentes épocas.", color: "#f0d28a", icon: "M8 3h8v6a4 4 0 0 1-8 0ZM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 1v5m-4 3h8m-6-3h4v3" },
  new: { art: newArt, hint: "Veja o que chegou recentemente ao catálogo.", color: "#a6c3ff", icon: "m13 2-9 12h7l-1 8 10-12h-7Z" },
  upcoming: { art: upcomingArt, hint: "Confira jogos com lançamento previsto.", color: "#f6a6d6", icon: "M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2m5 9 4 3-4 3Z" },
};

function CategoryLink({ section }) {
  const style = CATEGORY_STYLES[section.id] || CATEGORY_STYLES.weekly;
  return (
    <a className="category-card" href={`#shelf-${section.id}`} aria-label={`Explorar ${section.title}`} style={{ "--category-color": style.color }}>
      <img className="category-art" src={style.art} width="512" height="341" alt="" loading="lazy" decoding="async" />
      <span className="category-topline">
        <span className="category-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={style.icon} /></svg></span>
      </span>
      <span className="category-title">{section.title}</span>
      <span className="category-hint">{style.hint}</span>
      <span className="category-footer">
        <span>{section.total > 0 ? `${section.total.toLocaleString("pt-BR")} títulos para explorar` : "Conheça a seleção"}</span>
        <span className="category-arrow" aria-hidden="true">↗</span>
      </span>
    </a>
  );
}

function Shelf({ title, description, initial, section = "", query = "" }) {
  const { games, rememberGames } = useGames();
  const [extra, setExtra] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const byId = new Map(games.map((game) => [game.id, game]));
  const displayed = [...new Map([...initial.games, ...extra].map((game) => [game.id, game])).values()];
  const shelfRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    if (!section) return;
    const shelf = shelfRef.current;
    const updateEdges = () => {
      const start = shelf.scrollLeft <= 3;
      const end = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 3;
      setEdges((current) => current.start === start && current.end === end ? current : { start, end });
    };
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(shelf);
    for (const card of shelf.children) observer.observe(card);
    shelf.addEventListener("scroll", updateEdges, { passive: true });
    return () => { observer.disconnect(); shelf.removeEventListener("scroll", updateEdges); };
  }, [section, displayed.length]);
  function scrollShelf(direction) {
    if (direction < 0 ? edges.start : edges.end) return;
    const shelf = shelfRef.current;
    shelf.scrollBy({
      left: direction * shelf.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
  async function loadMore() {
    setLoading(true); setError("");
    try {
      const data = await readCatalog(`/api/games?${new URLSearchParams({ section, q: query, page: page + 1, limit: initial.limit })}`);
      rememberGames(data.games); setExtra((current) => [...current, ...data.games]);
      setPage(data.page); setHasMore(data.hasMore);
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }
  return (
    <section id={`shelf-${section || "all"}`} className={`catalog-section ${section ? "discovery-shelf" : ""}`} aria-label={title}>
      <div className="shelf-heading"><h2 className="page-title">{title}</h2>
        <span className="shelf-count">{initial.total.toLocaleString("pt-BR")} títulos</span></div>
      {SHELF_INTROS[section] && <p className="shelf-intro">{initial.notice || SHELF_INTROS[section]}</p>}
      {description && <details className="shelf-criteria"><summary>Como esta seleção é feita</summary><p>{description}</p></details>}
      <div className={section && displayed.length ? "shelf-navigation" : undefined}>
      {section && displayed.length > 0 && <button type="button" className="shelf-arrow" aria-label={`Jogos anteriores em ${title}`} aria-controls={`games-${section}`} aria-disabled={edges.start} tabIndex={edges.start ? -1 : undefined} onClick={() => scrollShelf(-1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
      </button>}
      <div ref={shelfRef} id={section ? `games-${section}` : undefined} className="games-grid" tabIndex={section && displayed.length ? 0 : undefined} role={section ? "group" : undefined} aria-label={section ? `Jogos de ${title}; role para explorar` : undefined}>
        {displayed.map((game) => <GameCard key={game.id} game={{ ...(byId.get(game.id) || game), metric: game.metric }} />)}
      </div>
      {section && displayed.length > 0 && <button type="button" className="shelf-arrow" aria-label={`Próximos jogos em ${title}`} aria-controls={`games-${section}`} aria-disabled={edges.end} tabIndex={edges.end ? -1 : undefined} onClick={() => scrollShelf(1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </button>}
      </div>
      {!displayed.length && <p className="shelf-empty">{section === "trending" ? "Aguardando a coleta do ranking Steam. Explore também os destaques da semana." : "Novos títulos aparecerão aqui conforme o catálogo for atualizado."}</p>}
      {loading && <Skeleton variant="cards" count={3} label="Carregando mais jogos…" />}{error && <p role="alert">{error}</p>}
      {hasMore && <button className="btn-ghost load-more" disabled={loading} onClick={loadMore}>
        {loading ? "Carregando..." : `Ver mais — ${title}`}
      </button>}
    </section>
  );
}

function CatalogError({ error, retry }) {
  return <div>
    <p role="alert">{error}</p>
    {import.meta.env.VITE_GITHUB_PAGES !== "true" && (
      <button type="button" className="btn-ghost" onClick={retry}>Tentar novamente</button>
    )}
  </div>;
}

function SearchResults({ query, section, sectionTitle }) {
  const { data, error, loading, retry } = useCatalog(`/api/games?${new URLSearchParams({ q: query, section })}`);
  if (loading) return <Skeleton variant="cards" count={6} label="Buscando no catálogo..." />;
  if (error && !data) return <CatalogError error={error} retry={retry} />;
  return <>
    {error && <CatalogError error={error} retry={retry} />}
    {data?.games.length
      ? <Shelf key={`${query}-${section}`} title={sectionTitle || "Resultados do catálogo"} initial={data} query={query} section={section} />
      : <EmptyState hint="Tente outro termo ou remova o filtro de categoria." />}
  </>;
}

function CatalogHero() {
  return (
    <section className="catalog-hero" aria-labelledby="catalog-title">
      <picture className="catalog-hero-art">
        <source media="(max-width: 650px)" srcSet={heroArtMobile} />
        <img src={heroArt} alt="" width="1536" height="1024" fetchPriority="high" />
      </picture>
      <div className="catalog-hero-copy">
        <p className="catalog-eyebrow">Catálogo de jogos</p>
        <h1 id="catalog-title">Descubra seu <em>próximo jogo.</em></h1>
        <p className="catalog-lead">Explore lançamentos, reencontre clássicos e monte sua biblioteca com os jogos que você quer jogar.</p>
        <div className="catalog-hero-actions">
          <a className="btn-details catalog-hero-primary" href="#catalogo">Explorar categorias <span aria-hidden="true">↓</span></a>
          <Link className="btn-ghost" to="/roleta-gamer">Experimentar a roleta <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </section>
  );
}

function CatalogPicks({ data }) {
  const candidates = [...data.sections.map((section) => section.games.find((game) => game.cover)), ...data.catalog.games];
  const picks = [...new Map(candidates.filter((game) => game?.cover).map((game) => [game.id, game])).values()].slice(0, 3);
  if (!picks.length) return null;

  return (
    <section className="catalog-showcase" aria-labelledby="catalog-picks-title">
      <h2 id="catalog-picks-title">Jogos para descobrir</h2>
      <ul className="catalog-picks">
        {picks.map((game) => <li key={game.id}>
          <Link className="catalog-pick" to={`/jogo/${game.id}`}>
            <GameImage src={game.cover} size="cover_small_2x" alt="" loading="lazy" />
            <span>{game.title}</span>
          </Link>
        </li>)}
      </ul>
    </section>
  );
}

export default function Catalogo({ cookiesAccepted = false, onCookieSettings }) {
  const [params, setParams] = useSearchParams();
  const [composition, setComposition] = useState(null);
  const searchInput = useRef(null);
  const categoryFilter = useRef(null);
  const query = params.get("q") || "";
  const section = params.get("section") || "";
  function updateSearch(key, value) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });
  }
  const setQuery = (value) => updateSearch("q", value);
  const setSection = (value) => updateSearch("section", value);
  const { data, error, loading, retry } = useCatalog("/api/home");
  const searching = Boolean(query.trim() || section);
  const sectionTitle = data?.sections.find((item) => item.id === section)?.title;

  return (
    <>
      <Header>
        <div className="search-tools" role="search" aria-label="Pesquisar no catálogo">
        <div className="search-wrap">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input ref={searchInput} type="search" id="searchInput" aria-label="Buscar jogos" maxLength={120}
            placeholder="Buscar jogos" autoComplete="off"
            value={composition ?? query}
            onCompositionStart={() => setComposition(query)}
            onCompositionEnd={(event) => { setComposition(null); setQuery(event.currentTarget.value); }}
            onChange={(event) => {
              if (event.nativeEvent.isComposing || composition !== null) setComposition(event.target.value);
              else setQuery(event.target.value);
            }} />
          {(composition ?? query) && <button type="button" className="search-clear" aria-label="Limpar texto da busca" onClick={() => {
            setComposition(null); setQuery(""); searchInput.current.focus();
          }}>×</button>}
        </div>
        <details className="search-filter" onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary").focus();
          }
        }}>
          <summary className={`filter-trigger ${section ? "is-active" : ""}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M4 7h9m4 0h3M4 17h3m4 0h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
            <span>Filtros</span>{section && <span className="filter-badge" aria-label="1 filtro ativo">1</span>}
          </summary>
          <div className="filter-panel">
            <span className="filter-eyebrow">UMA DESCOBERTA MAIS SUA</span>
            <label htmlFor="categoryFilter">Explorar por categoria</label>
            <select ref={categoryFilter} id="categoryFilter" value={section} onChange={(event) => setSection(event.target.value)}>
              <option value="">Todas as categorias</option>
              {data?.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
            <p>Combine uma categoria com o título, gênero ou modo de jogo que procura.</p>
            <button type="button" className="filter-reset" disabled={!section} onClick={() => {
              categoryFilter.current.focus();
              setSection("");
            }}>Limpar filtro</button>
          </div>
        </details>
        </div>
        <span className="result-count">{data && <><strong>{data.catalog.total.toLocaleString("pt-BR")}</strong><span>jogos para descobrir</span></>}</span>
      </Header>
      <main className="catalog-page">
        {!searching && <CatalogHero />}
        <section id="catalogo" className="catalog-discovery" aria-labelledby="catalog-section-title">
          <div className="catalog-heading">
            <div>
              {searching ? <h1 id="catalog-section-title">Busca no catálogo</h1> : <h2 id="catalog-section-title">Explore por categoria</h2>}
            </div>
            {data && !searching && <a className="catalog-browse" href="#shelf-all">
              <span>Todos os jogos <span aria-hidden="true">↗</span></span>
              <small>{data.catalog.total.toLocaleString("pt-BR")} títulos no catálogo</small>
            </a>}
          </div>
          {searching && <div className="search-context" role="status">
            <span>{query.trim() ? <>Buscando por <strong>“{query.trim()}”</strong></> : "Explorando o catálogo"}</span>
            {sectionTitle && <span className="active-filter">{sectionTitle}<button type="button" aria-label={`Remover filtro ${sectionTitle}`} onClick={() => {
              setSection(""); searchInput.current.focus();
            }}>×</button></span>}
            <button type="button" className="search-reset" onClick={() => { setParams({}); setComposition(null); searchInput.current.focus(); }}>Limpar busca</button>
          </div>}
          {loading && !searching && <Skeleton variant="categories" count={6} label="Carregando catálogo..." />}
          {error && !searching && <CatalogError error={error} retry={retry} />}
          {data && !searching && <nav className="discovery-nav" aria-label="Explorar categorias">
            {data.sections.map((section) => <CategoryLink key={section.id} section={section} />)}
          </nav>}
        </section>
        {data && !searching && <CatalogPicks data={data} />}
        {!searching && <FeaturedGame cookiesAccepted={cookiesAccepted} onCookieSettings={onCookieSettings} />}
        {data && <details className="catalog-sync"><summary>
          <span className="sync-indicator" aria-hidden="true" />
          {data.status.lastSuccess ? `Catálogo atualizado · ${new Date(data.status.lastSuccess).toLocaleDateString("pt-BR")}` : "Preparando seu catálogo"}
          {(data.status.stale || data.status.degraded) && data.status.lastSuccess && " · Atualização pendente"}
        </summary><p className="catalog-note" role="status">
          {data.status.lastSuccess ? `Atualizado em ${new Date(data.status.lastSuccess).toLocaleString("pt-BR")}.` : "Aguardando a primeira sincronização."}
          {!data.status.configured && " A integração com a IGDB ainda precisa ser configurada no servidor."}
          {(data.status.stale || data.status.degraded) && data.status.lastSuccess && " Exibindo os últimos dados salvos; atualização pendente."}
          {data.status.syncing && " Sincronização em andamento."}
          {!data.status.importComplete && data.status.configured && " O catálogo está sendo ampliado gradualmente."}
          {data.status.pendingUpdates && " Há atualizações adicionais aguardando processamento."}
        </p></details>}

        {loading && !searching && <Skeleton variant="cards" count={4} label="Carregando jogos…" />}
        {searching ? <SearchResults key={`${query.trim()}-${section}`} query={query.trim()} section={section} sectionTitle={sectionTitle} /> : data && <>
          {data.sections.map((section) => <Shelf key={`${section.id}-${data.status.lastSuccess}`} title={section.title}
            description={section.description} initial={section} section={section.id} />)}
          <Shelf key={`all-${data.status.lastSuccess}`} title="Todos os jogos, DLCs e expansões" initial={data.catalog} />
        </>}
      </main>
    </>
  );
}
