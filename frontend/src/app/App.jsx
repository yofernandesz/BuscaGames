import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import Footer from "../components/layout/Footer";
import { GamesProvider } from "../features/games/context/GamesProvider";
import { useGames } from "../features/games/hooks/useGames";
import Catalogo from "../features/games/pages/Catalogo";
import Detalhes from "../features/games/pages/Detalhes";
import ScrollToTop from "./ScrollToTop";
import Header from "../components/layout/Header";
import Skeleton from "../components/ui/Skeleton";
import InstallOnboarding from "../features/pwa/components/InstallOnboarding";
import PwaUpdate from "../features/pwa/components/PwaUpdate";

// O catálogo e a ficha são as entradas mais comuns e ficam no pacote inicial; as demais páginas carregam sob demanda.
const Privacidade = lazy(() => import("../pages/Privacidade"));
const Perfil = lazy(() => import("../features/account/pages/Perfil"));
const Comunidade = lazy(() => import("../features/community/pages/Comunidade"));
const PerfilPublico = lazy(() => import("../features/community/pages/Comunidade").then((page) => ({ default: page.PerfilPublico })));
const Biblioteca = lazy(() => import("../features/games/pages/Biblioteca"));
const RoletaGamer = lazy(() => import("../features/games/pages/RoletaGamer"));
const Notificacoes = lazy(() => import("../features/community/pages/Notificacoes"));
const TopFivePage = lazy(() => import("../features/topFive/pages/TopFive"));
const PlayingPage = lazy(() => import("../features/playing/pages/Playing"));
const Admin = lazy(() => import("../features/admin/pages/Admin"));
const RadarGamer = lazy(() => import("../features/radar/pages/RadarGamer"));
const AccountEmail = lazy(() => import("../features/account/pages/AccountEmail"));

export default function App() {
  return <GamesProvider><AppContent /></GamesProvider>;
}

const cookieChoiceKey = "buscagames:cookie-choice";
const privateRoutes = /^\/(?:perfil\/?$|(?:admin|biblioteca|notificacoes|meu-top-5|jogando-agora|confirmacao-pendente|verificar-email|recuperar-senha|redefinir-senha)(?:\/|$))/i;

function MissingPage() {
  useEffect(() => { document.title = "Página não encontrada — BuscaGames"; }, []);
  return <><meta name="robots" content="noindex" /><Header /><main id="conteudo" tabIndex={-1} className="route-state">
    <h1>Página não encontrada</h1>
    <p>Confira o endereço ou volte ao catálogo para explorar os jogos.</p>
    <Link className="btn-details" to="/">Abrir catálogo</Link>
  </main></>;
}

class RouteBoundary extends Component {
  state = { failed: false, pathname: this.props.pathname };
  static getDerivedStateFromProps({ pathname }, state) {
    return pathname === state.pathname ? null : { pathname, failed: false };
  }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <><Header /><main id="conteudo" tabIndex={-1} className="route-state">
      <h1>Esta página não pôde ser carregada</h1>
      <p>Recarregue a página para tentar novamente.</p>
      <button type="button" className="btn-details" onClick={() => window.location.reload()}>Recarregar página</button>
      <Link className="btn-ghost" to="/">Voltar ao catálogo</Link>
    </main></>;
  }
}

function readCookieChoice() {
  try {
    const stored = localStorage.getItem(cookieChoiceKey);
    return stored === "accepted" || stored === "rejected" ? stored : null;
  } catch { return null; }
}

function AppContent() {
  const { user, accountLoading, loginRequest } = useGames();
  const { pathname, search } = useLocation();
  const [cookieChoice, setCookieChoice] = useState(readCookieChoice);
  useEffect(() => {
    function syncChoice(event) {
      if (event.storageArea === window.localStorage && (event.key === cookieChoiceKey || event.key === null)) {
        setCookieChoice(readCookieChoice());
      }
    }
    window.addEventListener("storage", syncChoice);
    return () => window.removeEventListener("storage", syncChoice);
  }, []);
  const [reviewingCookies, setReviewingCookies] = useState(false);
  const showCookieNotice = reviewingCookies || (!accountLoading && !user && cookieChoice === null);
  const cookieSettings = useRef(null);
  const cookieBanner = useRef(null);
  useEffect(() => {
    if (!showCookieNotice || !window.ResizeObserver) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      root.style.setProperty("--cookie-space", `${entry.target.getBoundingClientRect().height + 32}px`);
    });
    observer.observe(cookieBanner.current);
    return () => { observer.disconnect(); root.style.removeProperty("--cookie-space"); };
  }, [showCookieNotice]);
  function chooseCookies(choice) {
    setCookieChoice(choice);
    setReviewingCookies(false);
    try { localStorage.setItem(cookieChoiceKey, choice); }
    catch { /* Com armazenamento bloqueado, a escolha vale nesta página. */ }
    cookieSettings.current?.focus({ preventScroll: true });
  }
  function reviewCookies() {
    setReviewingCookies(true);
    requestAnimationFrame(() => cookieBanner.current?.focus());
  }
  const skipLink = <a className="skip-link" href="#conteudo" onClick={(event) => {
    const main = document.getElementById("conteudo");
    if (!main) return;
    event.preventDefault();
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: "start", behavior: "instant" });
  }}>Pular para o conteúdo</a>;
  if (user?.topFivePending) return <div className="app"><meta name="robots" content="noindex" />{skipLink}<Suspense fallback={<main id="conteudo" tabIndex={-1} className="route-state"><Skeleton variant="form" label="Carregando página…" /></main>}><TopFivePage key={user.id} onboarding /></Suspense></div>;
  const routeLoading = /^\/admin(?:\/|$)/.test(pathname) ? (/^\/admin(?:\/dashboard)?\/?$/.test(pathname) ? "dashboard" : "table") : "form";
  return (
      <div className="app">
        {privateRoutes.test(pathname) && <meta name="robots" content="noindex" />}
        {skipLink}
        <ScrollToTop />
        {showCookieNotice && <section className="cookie-notice" aria-labelledby="cookie-title" tabIndex={-1} ref={cookieBanner} onKeyDown={(event) => {
          if (event.key === "Escape") { event.stopPropagation(); chooseCookies("rejected"); }
        }}>
          <div className="cookie-notice-heading">
            <span className="cookie-notice-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12a4 4 0 0 1-4-4 4 4 0 0 1-4-4V3a9 9 0 1 0 9 9Z" /><path d="M8 8h.01M7 14h.01M12 17h.01M13 11h.01" strokeWidth="3" /></svg>
            </span>
            <div>
              <h2 id="cookie-title">Cookies e sua privacidade</h2>
            </div>
            <button type="button" className="cookie-notice-close" aria-label="Fechar aviso e continuar sem cookies opcionais" title="Continuar sem cookies opcionais" onClick={() => chooseCookies("rejected")}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div className="cookie-notice-copy">
            <p>Explore à vontade. Cookies opcionais permitem usar o player do YouTube; o catálogo funciona sem eles.</p>
          </div>
          <details className="cookie-notice-details">
            <summary>Como usamos seus dados</summary>
          <dl className="cookie-notice-summary">
            <div><dt>Neste navegador</dt><dd>Registros antigos deste navegador e dados da sua conta são mantidos, mesmo ao recusar.</dd></div>
            <div><dt>Com sua permissão</dt><dd>O player do YouTube só carrega após aceitar os cookies opcionais.</dd></div>
          </dl>
          <div className="cookie-notice-footnote">
            <p>Sua escolha fica salva neste navegador. Você pode alterá-la em “Preferências de cookies”. Se o armazenamento estiver bloqueado, ela vale apenas nesta página.</p>
            <p><Link to="/privacidade">Leia a Política de Privacidade completa.</Link></p>
          </div>
          </details>
          <div className="cookie-notice-actions">
            <button type="button" className="btn-ghost" onClick={() => chooseCookies("rejected")}>Recusar opcionais</button>
            <button type="button" className="btn-ghost" onClick={() => chooseCookies("accepted")}>Aceitar cookies</button>
          </div>
        </section>}
        <RouteBoundary pathname={pathname}>
        <Suspense fallback={<>{!pathname.startsWith("/admin") && <Header />}<main id="conteudo" tabIndex={-1} className="route-state"><Skeleton variant={routeLoading} label="Carregando página…" /></main></>}>
        <Routes>
          <Route path="/notificacoes" element={<Notificacoes />} />
          <Route path="/admin/:section?" element={<Admin />} />
          <Route path="/perfil" element={<Perfil onCookieSettings={reviewCookies} />} />
          <Route path="/confirmacao-pendente" element={<AccountEmail key="pending" mode="pending" />} />
          <Route path="/verificar-email" element={<AccountEmail key="verify" mode="verify" />} />
          <Route path="/recuperar-senha" element={<AccountEmail key="forgot" mode="forgot" />} />
          <Route path="/redefinir-senha" element={<AccountEmail key="reset" mode="reset" />} />
          <Route path="/meu-top-5" element={<TopFivePage key={`edit:${user?.id}`} />} />
          <Route path="/meu-top-5/avaliar" element={<TopFivePage key={`rate:${user?.id}`} rating />} />
          <Route path="/jogando-agora" element={<PlayingPage key={user?.id} />} />
          <Route path="/perfil/:id" element={<PerfilPublico />} />
          <Route path="/comunidade" element={<Comunidade />} />
          <Route path="/privacidade" element={<Privacidade onCookieSettings={reviewCookies} />} />
          <Route path="/" element={<Catalogo cookiesAccepted={cookieChoice === "accepted" && !reviewingCookies} onCookieSettings={reviewCookies}
            showInstallReminder={import.meta.env.PROD && import.meta.env.VITE_GITHUB_PAGES !== "true"
              && !accountLoading && !loginRequest && !showCookieNotice && user?.pwaInstallTutorialAvailable !== true} />} />
          <Route path="/biblioteca" element={<Biblioteca />} />
          <Route path="/roleta-gamer" element={<RoletaGamer />} />
          <Route path="/radar-gamer" element={<RadarGamer />} />
          <Route path="/jogo/:id" element={<Detalhes />} />
          <Route path="*" element={<MissingPage />} />
        </Routes>
        </Suspense>
        </RouteBoundary>

        {pathname === "/" && !search && !accountLoading && !loginRequest && !reviewingCookies && user && (
          <InstallOnboarding key={user.id} accountId={user.id} available={user.pwaInstallTutorialAvailable === true} />
        )}
        <PwaUpdate />
        <Footer cookieSettingsRef={cookieSettings} onCookieSettings={reviewCookies} />
      </div>
  );
}
