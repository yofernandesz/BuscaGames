import Logo from "./Logo";
import { NavLink } from "react-router-dom";
import { useGames } from '../../features/games/hooks/useGames';
import NotificationButton from '../../features/community/components/NotificationButton';

// The icons appear only in the phone tab bar; .nav-extra shortens the label there without changing the link name.
function NavItem({ to, end, icon, children }) {
  return <NavLink to={to} end={end}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
    <span>{children}</span>
  </NavLink>;
}

export default function Header({ children }) {
  const { user, requestLogin, accountLoading, radarEnabled } = useGames();
  return (
    <header className="header">
      <div className="header-inner">
        <Logo />
        <nav className="main-nav" aria-label="Navegação principal">
          <NavItem to="/" end icon={<path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z" />}>Catálogo</NavItem>
          <NavItem to="/roleta-gamer" icon={<><circle cx="12" cy="13" r="8" /><circle cx="12" cy="13" r="2" /><path d="M12 11V5m1.7 9 5.2 3M10.3 14l-5.2 3M10.5 2h3L12 4.5Z" /></>}>Roleta <span className="nav-extra">Gamer</span></NavItem>
          {radarEnabled && <NavItem to="/radar-gamer" icon={<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="m12 12 6-6M15.5 16h.01" /></>}>Radar <span className="nav-extra">Gamer</span></NavItem>}
          <NavItem to="/biblioteca" icon={<path d="M5 4h4v16H5zM9 4h4v16H9zM14.5 5.2l3.6-1 3.4 14.8-3.7 1z" />}><span className="nav-extra">Minha</span> <span className="nav-main">biblioteca</span></NavItem>
          <NavItem to="/comunidade" icon={<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.3 3.3 0 0 1 0 6M18 14.5c2.3.8 3.5 2.7 3.5 5.5" /></>}>Comunidade</NavItem>
          <NavItem to="/perfil" icon={<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" /></>}>Perfil</NavItem>
        </nav>
        <div className="header-account">
          {user && <NotificationButton key={user.id} />}
          {!user && <button className="header-login" type="button" disabled={accountLoading} onClick={() => requestLogin()}>Entrar <span aria-hidden="true">↗</span></button>}
        </div>
        {children && <div className="header-tools">{children}</div>}
      </div>
    </header>
  );
}
