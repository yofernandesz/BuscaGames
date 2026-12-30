import Skeleton from "../../../components/ui/Skeleton";
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import DashboardCharts from '../components/DashboardCharts';
import Reports from '../components/Reports';
import { format } from '../lib/chartMath';
import Avatar from '../../../components/ui/Avatar';
import ReviewBadge from '../../../components/ui/ReviewBadge';
import { useGames } from '../../games/hooks/useGames';
import Logo from '../../../components/layout/Logo';
import { communityApi } from '../../../lib/communityApi';
import { validateAccount } from '../../../../../shared/accountPolicy.mjs';
import '../styles/admin.css';

const sections = {
  dashboard: ['Dashboard', 'Visão geral', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  usuarios: ['Usuários', 'Contas cadastradas', 'M16 21v-2a6 6 0 0 0-12 0v2 M10 4a4 4 0 1 0 .01 0 M18 6a4 4 0 0 1 0 7 M18 16q4 0 4 5'],
  verificacoes: ['Verificações', 'Cadastros pendentes de revisão', 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 12l3 3 5-6'],
  administradores: ['Administradores', 'Equipe com acesso ao painel', 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M9 12h6 M12 9v6'],
  registros: ['Auditoria', 'Histórico de acessos, permissões e ações administrativas', 'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5'],
  atividades: ['Atividades', 'Comentários da comunidade', 'M2 12h5l3-8 4 16 3-8h5'],
  rotina: ['Rotina', 'Filas de atualização do catálogo', 'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18 M7 15h6'],
  vinculos: ['Vínculos', 'Contas conectadas ao Google', 'M10 14l4-4 M8 11l-3 3a4 4 0 0 0 6 6l3-3 M16 13l3-3a4 4 0 0 0-6-6l-3 3'],
  chat: ['Chat', 'Conversa da equipe', 'M3 4h18v13H9l-6 4z M7 9h10 M7 13h6'],
  relatorios: ['Relatórios', 'Resumo da comunidade e do catálogo', 'M5 2h10l4 4v16H5z M9 17v-3 M12 17V9 M15 17v-5'],
};

function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round"><path d={sections[name][2]} /></svg>;
}

function Login({ onLogin }) {
  const { googleEnabled } = useGames();
  const [params, setParams] = useSearchParams();
  const [error, setError] = useState(() => {
    const outcome = params.get('adminAuth');
    if (!outcome) return {};
    const messages = {
      google_admin_denied: 'Esta conta Google não tem acesso ao painel. Use a conta autorizada pelo administrador.',
      google_cancelled: 'Login com Google cancelado. Você pode tentar novamente.',
      google_blocked: 'Conta bloqueada pela administração.',
    };
    return { message: messages[outcome] || 'Não foi possível entrar com o Google. Tente novamente.' };
  });
  useEffect(() => {
    if (params.has('adminAuth')) {
      const next = new URLSearchParams(params);
      next.delete('adminAuth');
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  async function googleLogin() {
    setBusy(true);
    setError({});
    try {
      const { url } = await communityApi('/api/auth/google/start', { method: 'POST', body: { adminLogin: true } });
      window.location.assign(url);
    } catch (e) { setError(e); setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const invalid = validateAccount(body, false);
    if (invalid) { setError(invalid); form.elements[invalid.field].focus(); return; }
    setBusy(true);
    setError({});
    try { await communityApi('/api/admin/login', { method: 'POST', body }); onLogin(); }
    catch (e) { setError(e); }
    finally { setBusy(false); }
  }
  return <main id="conteudo" tabIndex={-1} className="admin-login"><div className="admin-login-brand"><Logo /></div>
    <section className="admin-login-card auth-form"><span className="admin-shield"><Icon name="verificacoes" /></span>
      <h1>Acesso administrativo</h1><p>Entre com a conta autorizada a administrar o BuscaGames.</p>
      <button type="button" className="auth-google" disabled={busy || !googleEnabled} onClick={googleLogin}>Entrar com Google</button>
      {!googleEnabled && <p className="auth-help">Login com Google indisponível neste ambiente.</p>}
      <div className="auth-divider"><span>ou use seu e-mail e senha</span></div>
      <form noValidate onSubmit={submit}>
        <label htmlFor="admin-email">E-mail</label><input id="admin-email" name="email" type="email" autoComplete="username" required aria-invalid={error.field === 'email'} aria-describedby="admin-error" />
        <label htmlFor="admin-password">Senha</label><div className="auth-password"><input id="admin-password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required aria-invalid={error.field === 'password'} aria-describedby="admin-error" />
        <button className="auth-show" type="button" aria-pressed={visible} aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisible(!visible)}>{visible ? 'Ocultar' : 'Mostrar'}</button></div>
        <p id="admin-error" className="auth-error" role="alert">{error.message}</p>
        <button className="auth-submit" disabled={busy}>{busy ? 'Entrando…' : 'Entrar no painel'}<span aria-hidden="true">↗</span></button>
      </form><Link to="/">Voltar ao catálogo</Link>
    </section></main>;
}

function AccessManager({ section, request, busy, selection, setSelection }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const dialog = useRef(null);
  useEffect(() => {
    if (selection && !dialog.current.open) dialog.current.showModal();
  }, [selection]);
  function close() { dialog.current?.close(); setSelection(null); setError(''); }
  const labels = { grant: 'Conceder acesso', revoke: 'Revogar acesso', block: 'Bloquear usuário', unblock: 'Desbloquear usuário', ban: 'Banir usuário' };
  const consequences = { grant: 'poderá acessar os dados do painel e gerenciar outros administradores.', revoke: 'perderá o acesso ao painel e terá as sessões administrativas encerradas.', block: 'terá as sessões encerradas e ficará sem acesso à conta.', unblock: 'poderá entrar novamente na conta.', ban: 'perderá o acesso. O perfil, os comentários, as respostas e as demais atividades serão removidos da comunidade. As respostas de outros jogadores nos comentários dessa conta também serão removidas. Esta ação não pode ser desfeita.' };
  const banning = selection?.action === 'ban';
  return <>{section === 'administradores' && <form className="admin-compose" noValidate onSubmit={e => {
    e.preventDefault(); setSelection({ email: email.trim(), action: 'grant' });
  }}><label htmlFor="grant-email">E-mail da conta que receberá acesso</label><input type="email" id="grant-email" value={email} onChange={e => setEmail(e.target.value)} />
    <button className="btn-ghost" disabled={busy || !email.trim()}>Conceder acesso</button></form>}
    <dialog className="admin-confirm" ref={dialog} aria-labelledby="access-title" aria-describedby="access-consequences"
      onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
      <h2 id="access-title">{labels[selection?.action]}?</h2>
      <p id="access-consequences"><strong>{selection?.email}</strong> {consequences[selection?.action]}</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <div><button autoFocus className="btn-ghost" aria-disabled={busy} onClick={() => { if (!busy) close(); }}>Cancelar</button>
        <button className={'btn-ghost' + (banning ? ' admin-danger' : '')} disabled={busy} onClick={async () => {
          setError('');
          if (await request(selection, false, setError)) {
            close();
            setEmail('');
            if (banning) document.getElementById('admin-section-title')?.focus();
          }
        }}>{busy && banning ? 'Banindo…' : labels[selection?.action]}</button></div>
    </dialog></>;
}

const eventTones = {
  'Acesso administrativo concedido': 'good', 'Cadastro criado': 'good', 'Conta desbloqueada': 'good', 'Cadastro revisado': 'good',
  'Acesso administrativo revogado': 'alert', 'Conta bloqueada': 'alert', 'Banimento aplicado': 'alert',
};
const initials = name => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => [...part][0]).join('').toUpperCase();
const localTime = value => new Date(value.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function Person({ row, field }) {
  return <span className="admin-person"><Avatar key={row.avatarUrl} src={row.avatarUrl}><span className="admin-initials" aria-hidden="true">{initials(row[field])}</span></Avatar>
    <span>{row[field]}<ReviewBadge reviewed={row.reviewed} /></span></span>;
}

function RecordValue({ field, row }) {
  if (['Nome', 'Autor', 'Conta'].includes(field)) return <Person row={row} field={field} />;
  if (field === 'Data') return <time dateTime={row.Data.replace(' ', 'T') + 'Z'}>{localTime(row.Data)}</time>;
  if (field === 'Status') return <span className={'admin-pill ' + (row.Status === 'Ativo' ? 'is-good' : 'is-alert')}>{row.Status}</span>;
  if (field === 'Ação') return <span className={'admin-event is-' + (eventTones[row.Ação] ?? 'neutral')}>{row.Ação}</span>;
  return row[field];
}

function Queues({ rows, lastSync }) {
  return <><dl className="admin-queues">{rows.map(({ Rotina, Pendentes }) => <div key={Rotina}><dt>{Rotina}</dt><dd><b>{format(Pendentes)}</b>{Pendentes === 1 ? 'jogo na fila' : 'jogos na fila'}</dd>
    <dd><span className={'admin-pill ' + (Pendentes ? '' : 'is-good')}>{Pendentes ? 'Aguardando processamento' : 'Fila em dia'}</span></dd></div>)}</dl>
    {lastSync && <p className="admin-sync">Última sincronização concluída com a IGDB em <time dateTime={lastSync}>{new Date(lastSync).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}</time>.</p>}</>;
}

function Messages({ rows }) {
  return <ul className="admin-messages">{rows.map(row => <li key={row.id}>
    <Avatar key={row.avatarUrl} src={row.avatarUrl}><span className="admin-initials" aria-hidden="true">{initials(row.Autor)}</span></Avatar>
    <div><p><strong>{row.Autor}<ReviewBadge reviewed={row.reviewed} /></strong><time dateTime={row.Data.replace(' ', 'T') + 'Z'}>{localTime(row.Data)}</time></p><p>{row.Mensagem}</p></div>
  </li>)}</ul>;
}

// Explicit roles keep the table announced as one when narrow screens show rows as cards.
function RecordTable({ section, rows, renderAction }) {
  const columns = Object.keys(rows[0]).filter(key => !['id', 'reviewed', 'avatarUrl'].includes(key));
  return <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={sections[section][1]}><table role="table">
    <thead role="rowgroup"><tr role="row">{columns.map(key => <th role="columnheader" scope="col" key={key}>{key}</th>)}{renderAction && <th role="columnheader" scope="col">Ação</th>}</tr></thead>
    <tbody role="rowgroup">{rows.map((row, index) => <tr role="row" key={row.id ?? index}>{columns.map(key => <td role="cell" data-label={key} key={key}><RecordValue row={row} field={key} /></td>)}
      {renderAction && <td role="cell" className="admin-row-action">{renderAction(row)}</td>}</tr>)}</tbody></table></div>;
}

function UserActions({ row, admin, canBanUsers, busy, select }) {
  if (row.id === admin.id) return 'Sua conta';
  const active = row.Status === 'Ativo';
  const choose = (action) => select({ id: row.id, email: row['E-mail'], action });
  return <div className="admin-user-actions">
    <button className="btn-ghost" disabled={busy} onClick={() => choose(active ? 'block' : 'unblock')}>{active ? 'Bloquear' : 'Desbloquear'}</button>
    {canBanUsers && <button className="btn-ghost admin-danger" disabled={busy} onClick={() => choose('ban')}>Banir</button>}
  </div>;
}

function Panel({ section, data, page, onPage, request, busy }) {
  const [message, setMessage] = useState('');
  const [selection, setSelection] = useState(null);
  if (section === 'relatorios') return <Reports data={data} />;
  if (data.metrics) return <DashboardCharts metrics={data.metrics} charts={data.charts} />;
  if (section === 'rotina') return <Queues rows={data.rows} lastSync={data.lastSync} />;
  const actions = {
    usuarios: row => <UserActions row={row} admin={data.admin} canBanUsers={data.canBanUsers} busy={busy} select={setSelection} />,
    verificacoes: row => <button className="btn-ghost" disabled={busy} onClick={() => request({ id: row.id })}>Marcar como revisado</button>,
    administradores: row => row.id === data.admin.id ? 'Sua conta' : <button className="btn-ghost" disabled={busy} onClick={() => setSelection({ email: row['E-mail'], action: 'revoke' })}>Revogar acesso</button>,
  };
  return <>
    {['usuarios','administradores'].includes(section) && <AccessManager section={section} request={request} busy={busy} selection={selection} setSelection={setSelection} />}
    {section === 'usuarios' && !data.canBanUsers && <p className="auth-status" role="status">Banimento indisponível. Atualize a API do BuscaGames para habilitar essa ação.</p>}
    {section === 'chat' && <form className="admin-compose" noValidate onSubmit={async e => {
      e.preventDefault();
      if (await request({ message })) setMessage('');
    }}><label htmlFor="admin-message">Mensagem para a equipe</label><input id="admin-message" value={message} maxLength={500} onChange={e => setMessage(e.target.value)} disabled={busy} /><button className="btn-ghost" disabled={busy || !message.trim()}>Enviar mensagem</button></form>}
    {data.rows.length ? section === 'chat' ? <Messages rows={data.rows} /> : <RecordTable section={section} rows={data.rows} renderAction={actions[section]} /> : <p className="admin-empty">{section === 'verificacoes' ? 'Todos os cadastros foram revisados.' : section === 'chat' ? 'Envie a primeira mensagem para a equipe.' : 'Nenhum registro nesta seção.'}</p>}
    {data.pages > 1 && <div className="admin-pagination"><button className="btn-ghost" disabled={page === 1} onClick={() => onPage(page - 1)}>Anterior</button><span>Página {page} de {data.pages}</span><button className="btn-ghost" disabled={page >= data.pages} onClick={() => onPage(page + 1)}>Próxima</button></div>}
  </>;
}

// An API without detailed reports still sends the daily history to the dashboard.
async function loadSection(section, url, signal) {
  const data = await communityApi(url, { signal });
  if (section !== 'relatorios' || data.charts) return data;
  return { ...await communityApi('/api/admin/dashboard', { signal }), ...data };
}

function RefreshIcon({ turns }) {
  return <svg key={turns} className={turns ? 'is-turning' : undefined} aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3 M20 5v6h-6" /></svg>;
}

export default function Admin() {
  const { section = 'dashboard' } = useParams();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState('');
  const navigation = useRef(null);
  const url = '/api/admin/' + section + '?page=' + page;
  const valid = Object.hasOwn(sections, section);
  const adminTitle = result?.url === url && result.error?.status === 401 ? 'Acesso administrativo' : sections[section]?.[0];
  useEffect(() => {
    document.title = `${adminTitle || 'Administração'} — BuscaGames`;
  }, [adminTitle]);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    loadSection(section, url, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setResult({ url, section, data, at: new Date() });
      setAdmin(data.admin);
    }).catch(error => {
      if (controller.signal.aborted) return;
      // A failed refresh keeps the numbers on screen and says how old they are.
      setResult(previous => previous?.url === url && previous.data && error.status !== 401 ? { ...previous, stale: true } : { url, section, error });
      if (error.status === 401) setAdmin(null);
    });
    return () => controller.abort();
  }, [section, url, revision, valid]);
  const dashboardOpen = section === 'dashboard' && Boolean(result?.data) && result.url === url;
  useEffect(() => {
    if (!dashboardOpen) return;
    const update = () => {
      if (document.visibilityState === 'visible') setRevision(value => value + 1);
    };
    const timer = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [dashboardOpen]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 7000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const signedIn = Boolean(admin);
  useEffect(() => {
    // On narrow screens the menu is a horizontal strip: bring the open section into view.
    const strip = navigation.current;
    const current = strip?.querySelector('[aria-current]');
    if (current && strip.scrollWidth > strip.clientWidth) {
      const offset = current.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollLeft += offset - (strip.clientWidth - current.offsetWidth) / 2;
    }
  }, [section, signedIn]);
  if (!valid) return <Navigate replace to="/admin" />;
  const refresh = () => setRevision(r => r + 1);
  // While another page of the same section loads, the current rows stay in place.
  const data = result?.section === section && result.data;
  const waiting = data && result.url !== url;
  const error = result?.url === url && result.error;
  if (error?.status === 401) return <Login onLogin={() => { window.scrollTo({ top: 0, behavior: 'instant' }); setResult(null); setActionError(''); refresh(); }} />;
  const placeholder = error
    ? <div className="admin-empty"><p role="alert">{error.message}</p><button className="btn-ghost" onClick={refresh}>Tentar novamente</button></div>
    : <Skeleton variant={['dashboard', 'relatorios'].includes(section) ? 'dashboard' : 'table'} count={6} label="Carregando painel…" />;
  if (!admin) return <main id="conteudo" tabIndex={-1} className="admin-loading">{placeholder}</main>;
  async function request(body, logout = false, onError = setActionError) {
    if (busy) return false;
    setBusy(true); setActionError(''); setNotice(null);
    try {
      await communityApi('/api/admin/' + (logout ? 'logout' : section), { method: 'POST', body });
      if (logout) { setResult(null); setAdmin(null); }
      else {
        const userMessages = { ban: 'Usuário banido e removido da comunidade.', block: 'Usuário bloqueado.', unblock: 'Usuário desbloqueado.' };
        const messages = { usuarios: userMessages[body.action], chat: 'Mensagem enviada.', verificacoes: 'Cadastro marcado como revisado.', administradores: body.action === 'grant' ? 'Acesso concedido.' : 'Acesso revogado.' };
        setNotice({ section, text: messages[section] });
      }
      refresh(); return true;
    } catch (e) {
      if (e.status === 401) { setResult(null); setAdmin(null); refresh(); }
      else onError(e.message);
      return false;
    } finally { setBusy(false); }
  }
  const updated = data && result.at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return <main id="conteudo" tabIndex={-1} className={'admin-shell' + (collapsed ? ' is-compact' : '')}>
    <aside className="admin-rail"><div className="admin-identity"><span className="admin-shield"><Avatar key={admin.avatarUrl} src={admin.avatarUrl}><Icon name="administradores" /></Avatar></span><div><strong>{admin.name}<ReviewBadge reviewed={admin.reviewed} /></strong><small>Administrador</small></div></div>
      <button className="admin-toggle" type="button" aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg></button>
      <div className="admin-nav" ref={navigation}>{[Object.keys(sections).slice(0, 4), Object.keys(sections).slice(4)].map((group, index) => <nav key={index} aria-label={index ? 'Registros' : 'Administração'}>{index === 1 && <h2>Registros</h2>}
        {group.map(key => <Link to={'/admin/' + key} key={key} aria-label={sections[key][0]} title={sections[key][1]} aria-current={section === key ? 'page' : undefined}><Icon name={key} /><span>{sections[key][0]}</span></Link>)}</nav>)}</div>
    </aside>
    <section className="admin-work"><div className="admin-top"><Logo /><button className="btn-ghost" disabled={busy} onClick={() => request({}, true)}>Sair do painel</button></div>
      <header className="admin-heading"><div><h1 id="admin-section-title" tabIndex={-1}>{sections[section][0]}</h1><p>{sections[section][1]}</p></div>
        {data && <div className="admin-freshness"><span className={result.stale ? 'is-stale' : undefined}>{result.stale ? `Falha ao atualizar. Dados das ${updated}` : `Dados das ${updated}`}</span>
          <button type="button" className="btn-ghost" onClick={refresh}><RefreshIcon turns={revision} />Atualizar dados</button></div>}</header>
      <p role="alert" className="auth-error">{actionError}</p>
      <div className="admin-panel" key={section} aria-busy={Boolean(waiting)}>{data
        ? <Panel section={section} data={data} page={waiting ? page : data.page || page} onPage={p => setParams({ page: String(p) })} busy={busy || Boolean(waiting)} request={request} />
        : placeholder}</div>
    </section>
    <div className="admin-toast" role="status">{notice?.section === section && <p>{notice.text}</p>}</div>
  </main>;
}
