import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Header from '../../../components/layout/Header';
import Skeleton from '../../../components/ui/Skeleton';
import Avatar from '../../../components/ui/Avatar';
import { useGames } from '../../games/hooks/useGames';
import { useCommunityQuery } from '../../../hooks/useCommunityQuery';
import { communityApi } from '../../../lib/communityApi';
import '../styles/notifications.css';

export default function Notificacoes() {
  const { user, accountLoading, requestLogin } = useGames();
  const heading = useRef(null);
  useEffect(() => { document.title = 'Notificações | BuscaGames'; heading.current?.focus(); }, []);
  return <><Header /><main id="conteudo" tabIndex={-1} className="notifications-page">
    <div className="notifications-heading page-masthead">
      <h1 tabIndex={-1} ref={heading}>Notificações</h1>
      <p className="notifications-intro">Acompanhe novos seguidores, curtidas e respostas aos seus comentários.</p>
    </div>
    {accountLoading ? <Skeleton variant="rows" label="Carregando sua conta…" /> : !user ? <button className="btn-ghost" onClick={() => requestLogin()}>Entrar para ver notificações</button> : <NotificationList key={user.id} />}
  </main></>;
}

function NotificationList() {
  const [params, setParams] = useSearchParams();
  const before = params.get('antes');
  const query = useCommunityQuery(`/api/notifications${before ? `?before=${encodeURIComponent(before)}` : ''}`);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [hasNew, setHasNew] = useState(false);
  useEffect(() => {
    const arrived = () => setHasNew(true);
    window.addEventListener('notifications-arrived', arrived);
    return () => window.removeEventListener('notifications-arrived', arrived);
  }, []);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function change(path, body, transform, message) {
    if (busy) return;
    setBusy(true); setError(''); setFeedback('');
    try {
      const result = await communityApi(path, { method: 'PUT', body });
      if (!alive.current) return;
      query.update(data => transform(data, result));
      setFeedback(message);
      window.dispatchEvent(new Event('notifications-changed'));
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { if (alive.current) setBusy(false); }
  }
  const data = query.data;
  return <section aria-label="Suas notificações" aria-busy={query.loading || busy}>
    {hasNew && <div className="notification-new" role="status">Novas interações chegaram! <button className="btn-ghost" disabled={busy} onClick={() => { setHasNew(false); setParams({}); query.retry(); }}>Mostrar novas notificações</button></div>}
    {query.loading && <Skeleton variant="rows" label="Carregando notificações…" />}
    {query.error && <div role="alert"><p>{query.error}</p><button className="btn-ghost" onClick={query.retry}>Tentar novamente</button></div>}
    {data && <>
      <div className="notifications-toolbar">
        <strong>{data.unreadCount.toLocaleString('pt-BR')} {data.unreadCount === 1 ? 'não lida' : 'não lidas'}</strong>
        <button className="btn-ghost" disabled={busy || !data.unreadCount} onClick={() => change('/api/notifications/read', { throughId: data.latestId },
          (current, result) => ({ ...current, unreadCount: result.unreadCount, notifications: current.notifications.map(item => ({ ...item, readAt: item.readAt || new Date().toISOString() })) }), 'Notificações marcadas como lidas.')}>Marcar todas como lidas</button>
        <button className="btn-ghost" disabled={busy} onClick={query.retry}>Atualizar</button>
      </div>
      <label className="notification-preference"><input type="checkbox" checked={data.emailEnabled} disabled={busy} onChange={event => change('/api/notifications/preferences', { emailEnabled: event.target.checked },
        (current, result) => ({ ...current, emailEnabled: result.emailEnabled }), 'Preferência de email salva.')} />Receber alertas por email</label>
      {!data.emailAvailable && <p className="notifications-intro">O envio de emails ainda não está disponível. Sua preferência ficará salva.</p>}
      {!data.notifications.length ? <p className="notifications-empty">Nenhuma notificação por aqui. Novas interações com seu perfil e seus comentários aparecerão nesta lista.</p> : <ol className="notification-list">
        {data.notifications.map(item => <li key={item.id} data-kind={item.kind} className={item.readAt ? '' : 'notification-unread'}>
          <Link className="notification-avatar" to={`/perfil/${item.actorId}`} aria-label={`Ver perfil de ${item.actor}`}><Avatar src={item.avatarUrl}>{item.actor.slice(0, 2).toUpperCase()}</Avatar><span aria-hidden="true">{item.kind === 'follow' ? '+' : item.kind === 'like' ? '♥' : '↩'}</span></Link>
          <div className="notification-content"><span className="notification-kind">{item.kind === 'follow' ? 'Novo seguidor' : item.kind === 'like' ? 'Curtida recebida' : 'Nova resposta'}</span><p><Link to={`/perfil/${item.actorId}`}>{item.actor}</Link> {item.message}</p>
            {item.followerCount != null && <Link className="notification-followers" to={`/perfil/${item.actorId}?aba=followers`}>{item.followerCount.toLocaleString('pt-BR')} {item.followerCount === 1 ? 'seguidor' : 'seguidores'}</Link>}
            {item.gameTitle && <div className="notification-context"><strong>{item.gameTitle}</strong><p>Seu comentário: “{item.commentBody}”</p></div>}
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('pt-BR')}</time>
            <span className="notification-state">{item.readAt ? 'Lida' : 'Não lida'}</span>
          </div>
          <div className="notification-actions"><Link to={item.path}>{item.kind === 'follow' ? 'Ver perfil' : 'Ver conversa'}</Link>
            {!item.readAt && <button className="btn-ghost" disabled={busy} onClick={() => change('/api/notifications/read', { id: item.id },
              (current, result) => ({ ...current, unreadCount: result.unreadCount, notifications: current.notifications.map(row => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row) }), 'Notificação marcada como lida.')}>Marcar como lida</button>}
          </div>
        </li>)}
      </ol>}
      {(before || data.nextCursor) && <nav className="notifications-toolbar" aria-label="Paginação de notificações">
        {before && <button className="btn-ghost" disabled={busy} onClick={() => setParams({})}>Mais recentes</button>}
        {data.nextCursor && <button className="btn-ghost" disabled={busy} onClick={() => setParams({ antes: String(data.nextCursor) })}>Anteriores</button>}
      </nav>}
    </>}
    <p role="status">{busy ? 'Salvando…' : feedback}</p>
    {error && <p role="alert">{error}</p>}
  </section>;
}
