import { useState } from 'react';
import { Link } from 'react-router-dom';
import { comparePeriod, describeChange, format, percent, periodSeries, plural, reportCsv, summarize, weeklyRhythm } from '../lib/chartMath';
import CountUp from '../../../components/ui/CountUp';
import { BarList, DailyTable, Heatmap, PrintOnly, Switch, TimeChart } from './Charts';
import { AccountChart, Metrics, RatingsChart } from './DashboardCharts';

function PeriodCard({ label, history, days, series }) {
  const period = comparePeriod(history, days, series.key);
  const rising = period.previous !== null && period.total > period.previous;
  return <section className="dash-chart period-card"><h3>{label}</h3>
    <p className="period-total"><b><CountUp value={period.total} /></b><span className={rising ? 'is-rising' : undefined}>{describeChange(period)}</span></p>
    <TimeChart key={days} columns rows={history.slice(-days)} series={[series]} height={150} label={`${label} por dia nos últimos ${days} dias. Valores na tabela abaixo.`} />
  </section>;
}

function TopGames({ games }) {
  const peak = games[0]?.total;
  return <section className="dash-chart dash-wide"><div className="dash-chart-head"><h3>Jogos com mais participação</h3></div>
    {games.length ? <ol className="top-games">{games.map((game, index) => <li key={game.id} style={{ '--i': index }}>
      <span className="top-games-cover">{game.cover && <img src={game.cover.replace('t_cover_big', 't_cover_small')} alt="" width="45" height="60" loading="lazy" />}</span>
      <div><Link to={'/jogo/' + game.id}>{game.title}</Link>
        <p className="top-games-facts">{[game.favorites && plural(game.favorites, 'favorito', 'favoritos'), game.ratings && `${plural(game.ratings, 'nota', 'notas')} com média ${format(game.average, 1)}`,
          game.comments && plural(game.comments, 'comentário', 'comentários'), game.playing && `${format(game.playing)} jogando`].filter(Boolean).map(fact => <span key={fact}>{fact}</span>)}</p>
        <span className="top-games-bar" aria-hidden="true"><i style={{ width: game.total / peak * 100 + '%' }} /></span></div>
      <b aria-label={plural(game.total, 'interação', 'interações')}>{format(game.total)}</b>
    </li>)}</ol> : <p className="dash-empty">Favoritos, notas e comentários vão formar esta lista.</p>}
  </section>;
}

function Ranking({ title, items, empty, unit }) {
  const peak = items[0]?.value;
  return <section className="dash-chart"><div className="dash-chart-head"><h3>{title}</h3>{items.length > 0 && <small>{unit}</small>}</div>
    {items.length ? <BarList items={items.map(({ label, value }) => ({ label, value: format(value), share: value / peak }))} /> : <p className="dash-empty">{empty}</p>}
  </section>;
}

export default function Reports({ data }) {
  const { metrics, charts, report } = data;
  const [days, setDays] = useState(30);
  const history = report?.history ?? charts.history;
  const rows = history.slice(-days);
  const series = periodSeries(report);
  const rhythm = report && weeklyRhythm(rows);
  const { lead, details } = summarize({ metrics, charts, history, days, rhythm });
  return <div className="admin-report">
    <PrintOnly>BuscaGames, relatório dos últimos {days} dias. Gerado em</PrintOnly>
    <div className="report-toolbar">
      <Switch label="Período do relatório" value={days} onChange={setDays} options={[7, 30, 90].filter(value => value <= history.length).map(value => ({ value, label: value + ' dias' }))} />
      <a className="btn-ghost" download={`buscagames-relatorio-${days}-dias-${rows.at(-1).day}.csv`} href={'data:text/csv;charset=utf-8,' + encodeURIComponent(reportCsv({ metrics, charts, report, history, days }))}>Baixar relatório CSV</a>
      <button type="button" className="btn-ghost" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
    </div>
    <section className="report-summary" aria-label="Resumo do período" key={days}><p>{lead}</p><ul>{details.map(text => <li key={text}>{text}</li>)}</ul></section>
    {!report && <p className="auth-status report-legacy" role="status">Comentários, partidas, horários e jogos em destaque aparecem quando a API do BuscaGames for atualizada.</p>}

    <h2>Movimento em {days} dias</h2>
    <div className="dash-charts">{series.map(item => <PeriodCard key={item.key} label={item.label} history={history} days={days} series={item} />)}
      {report && <section className="dash-chart dash-wide"><div className="dash-chart-head"><h3>Quando a comunidade participa</h3><small>Cadastros, comentários e partidas, no horário de Brasília</small></div>
        <Heatmap week={rhythm.week} peak={rhythm.busiest.total} /></section>}
      <div className="dash-wide"><DailyTable rows={rows} series={series} /></div></div>

    <h2>Totais até hoje</h2>
    <Metrics metrics={metrics} />
    <div className="dash-charts">
      {report && <><TopGames games={report.games} />
        <div className="dash-stack"><section className="dash-chart"><div className="dash-chart-head"><h3>Recursos mais usados</h3><small>% das contas</small></div>
          <BarList items={report.adoption.map(({ label, value }) => ({ label, note: plural(value, 'conta', 'contas'), value: percent(value, charts.users) + '%', share: charts.users ? value / charts.users : 0 }))} /></section>
          <AccountChart {...charts} /></div>
        <div className="dash-stack"><Ranking title="Gêneros favoritos" unit="Favoritos" items={report.genres} empty="Os gêneros aparecem quando alguém favoritar um jogo." />
          <Ranking title="Onde estão jogando" unit="Jogadores" items={report.platforms} empty="As plataformas vêm da seção Jogando agora dos perfis." /></div></>}
      {report ? <div className="dash-wide"><RatingsChart ratings={charts.ratings} /></div> : <><AccountChart {...charts} /><RatingsChart ratings={charts.ratings} /></>}
    </div>
  </div>;
}
