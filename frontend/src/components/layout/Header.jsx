import Logo from "./Logo";
import { NavLink } from "react-router-dom";
import { useGames } from '../../features/games/hooks/useGames';
import NotificationButton from '../../features/community/components/NotificationButton';

export default function Header({ children }) {
  const { user, requestLogin, accountLoading, radarEnabled } = useGames();
  return (
    <header className="header">
      <div className="header-inner">
        <Logo />
        <nav className="main-nav" aria-label="Navegação principal">
          <NavLink to="/" end>Catálogo</NavLink>
          <NavLink to="/roleta-gamer">Roleta Gamer</NavLink>
          {radarEnabled && <NavLink to="/radar-gamer">Radar Gamer</NavLink>}
          <NavLink to="/biblioteca">Minha biblioteca</NavLink>
          <NavLink to="/comunidade">Comunidade</NavLink>
          <NavLink to="/perfil">Perfil</NavLink>
          {user && <NotificationButton key={user.id} />}
          {!user && <button className="header-login" type="button" disabled={accountLoading} onClick={() => requestLogin()}>Entrar <span aria-hidden="true">↗</span></button>}
        </nav>
        {children && <div className="header-tools">{children}</div>}
      </div>
    </header>
  );
}
