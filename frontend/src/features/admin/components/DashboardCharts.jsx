import { useState } from 'react';
import { Link } from 'react-router-dom';
import { averageRating, comparePeriod, describeChange, format, percent, plural } from '../lib/chartMath';
import CountUp from '../../../components/ui/CountUp';
import { BarList, DailyTable, Gauge, Switch, TimeChart } from './Charts';

const activity = [{ key: 'registrations', label: 'Cadastros' }, { key: 'reviews', label: 'Revisões' }];

function ActivityChart({ history }) {
  const [days, setDays] = useState(7);
  const rows = history.slice(-days);
  return <section className="dash-chart dash-wide">
    <div className="dash-chart-head"><h2>Cadastros e revisões</h2>
      <Switch label="Período do histórico" value={days} onChange={setDays} options={[7, 30].map(value => ({ value, label: value + ' dias' }))} />
    </div>
    <ul className="dash-legend">{activity.map(({ key, label }) => <li key={key}>{label} <b>{format(comparePeriod(history, days, key).total)}</b></li>)}</ul>
    <TimeChart key={days} rows={rows} series={activity} height={250} label={`Cadastros e revisões por dia nos últimos ${days} dias. Valores na tabela abaixo.`} />
    <DailyTable rows={rows} series={activity} />
  </section>;
}

export function AccountChart({ users, reviewed, blocked }) {
  const [view, setView] = useState('review');
  const access = view === 'access';
  const value = access ? users - blocked : reviewed;
  const parts = access ? ['Ativos', 'Bloqueados'] : ['Revisados', 'Pendentes'];
  return <section className="dash-chart"><div className="dash-chart-head"><h2>Perfis de usuários</h2>
    <Switch label="Distribuição dos perfis" value={view} onChange={setView} options={[{ value: 'review', label: 'Revisão' }, { value: 'access', label: 'Acesso' }]} /></div>
    <div className="dash-accounts"><Gauge value={value} total={users} label={parts[0].toLowerCase()} />
      <dl className="dash-breakdown">{parts.map((label, index) => <div key={label}><dt>{label}</dt><dd>{format(index ? users - value : value)}</dd></div>)}</dl></div>
  </section>;
}

export function RatingsChart({ ratings }) {
  const votes = new Map(ratings.map(row => [row.rating, row.votes]));
  const { votes: total, average } = averageRating(ratings);
  const peak = Math.max(1, ...votes.values());
  return <section className="dash-chart"><div className="dash-chart-head"><h2>Notas da comunidade</h2></div>
    {total ? <div className="dash-ratings"><p className="dash-average"><b>{format(average, 1)}</b><span className="dash-stars" aria-hidden="true" style={{ '--fill': average / 5 * 100 + '%' }}>★★★★★</span><small>média de {plural(total, 'avaliação', 'avaliações')}</small></p>
      <BarList items={[5, 4, 3, 2, 1].map(rating => { const value = votes.get(rating) || 0; return {
        label: rating + ' ★', name: rating === 1 ? '1 estrela' : rating + ' estrelas', value: format(value), share: value / peak }; })} /></div>
      : <p className="dash-empty">As notas aparecem aqui quando alguém avaliar um jogo.</p>}
  </section>;
}

export function Metrics({ metrics, charts }) {
  const [users, ...others] = metrics;
  const week = charts && comparePeriod(charts.history, 7, 'registrations');
  return <dl className={'admin-metrics' + (charts ? ' has-lead' : '')}>
    <div className={charts && 'admin-metric-lead'}><dt>{users.label}</dt><dd><CountUp value={users.value} /></dd>
      {charts && <dd className="admin-metric-note"><b>{week.total ? plural(week.total, 'conta nova', 'contas novas') : 'Nenhuma conta nova'} em 7 dias</b><span>{describeChange(week)}</span>
        <TimeChart columns rows={charts.history} series={activity.slice(0, 1)} height={96} label="Novas contas por dia nos últimos 30 dias." /></dd>}</div>
    {others.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd><CountUp value={value} /></dd></div>)}
  </dl>;
}

export default function DashboardCharts({ metrics, charts }) {
  const pending = charts.users - charts.reviewed;
  return <>
    <div className={'admin-attention' + (pending ? ' is-pending' : '')}><p>{pending
      ? <><strong>{plural(pending, 'cadastro aguarda', 'cadastros aguardam')} revisão.</strong> {percent(charts.reviewed, charts.users)}% das contas já foram revisadas.</>
      : <strong>Todos os cadastros foram revisados.</strong>}</p>
      {pending > 0 && <Link className="btn-details" to="/admin/verificacoes">Revisar cadastros</Link>}</div>
    <Metrics metrics={metrics} charts={charts} />
    <div className="dash-charts"><ActivityChart history={charts.history} /><AccountChart {...charts} /><RatingsChart ratings={charts.ratings} /></div>
  </>;
}
