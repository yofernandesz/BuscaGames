import Logo from "./Logo";
import { Link } from "react-router-dom";

const developerLinks = [
  {
    label: "GitHub",
    href: "https://github.com/yofernandesz",
    featured: true,
    icon: <path fill="currentColor" stroke="none" d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.49-.28-5.11-1.25-5.11-5.56 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.15a10.76 10.76 0 0 1 5.62 0c2.15-1.45 3.09-1.15 3.09-1.15.61 1.55.23 2.69.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.32-2.62 5.27-5.13 5.55.4.35.77 1.03.77 2.08v3.11c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z" />,
  },
  {
    label: "Portfólio",
    href: "https://yofernandesz.github.io/Arthur-Fernandes-Portifolio/",
    featured: true,
    icon: <>
      <rect x="3" y="7" width="18" height="14" rx="3" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-9 0v3" />
    </>,
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/fernandess_arthur/",
    icon: <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </>,
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/arthur-fernandes-549a72314/",
    icon: <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M7.5 10v7M11.5 17v-7m0 3a3 3 0 0 1 6 0v4" />
      <circle cx="7.5" cy="7" r="1" fill="currentColor" stroke="none" />
    </>,
  },
];

export default function Footer({ cookieSettingsRef, onCookieSettings }) {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-main">
          <div className="footer-brand">
            <Logo />
            <p>Descubra seu próximo jogo. Guarde seus favoritos.</p>
          </div>
          <div className="footer-creator">
            <p className="footer-label">Desenvolvido por</p>
            <h2>Arthur Fernandes<span aria-hidden="true">.</span></h2>
            <nav className="footer-developer-links" aria-label="Links de Arthur Fernandes">
              {developerLinks.map(({ label, href, featured, icon }) => (
                <a
                  key={href}
                  className={featured ? "footer-developer-link--featured" : undefined}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${label} de Arthur Fernandes (abre em nova aba)`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {icon}
                  </svg>
                  <span>{label}</span>
                  <svg className="footer-external" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 12 12 4M6 4h6v6" />
                  </svg>
                </a>
              ))}
            </nav>
          </div>
          <div className="footer-resources">
            <h2 className="footer-label">Privacidade e acesso</h2>
            <div className="footer-privacy-actions">
              <Link className="btn-ghost footer-privacy" to="/admin">Acesso administrativo</Link>
              <Link className="btn-ghost footer-privacy" to="/privacidade">Política de Privacidade</Link>
              <button ref={cookieSettingsRef} type="button" className="btn-ghost" onClick={onCookieSettings}>Preferências de cookies</button>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© 2026 BuscaGames. Todos os direitos reservados.</p>
          <p>Dados e imagens do catálogo: <a href="https://www.igdb.com/" target="_blank" rel="noopener noreferrer" aria-label="IGDB (abre em nova aba)">IGDB <span aria-hidden="true">↗</span></a></p>
        </div>
      </div>
    </footer>
  );
}
