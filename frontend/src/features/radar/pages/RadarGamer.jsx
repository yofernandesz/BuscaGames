import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Header from '../../../components/layout/Header';
import ShareButton from '../../../components/ui/ShareButton';
import Skeleton from '../../../components/ui/Skeleton';
import { communityApi } from '../../../lib/communityApi';
import FavoriteButton from '../../games/components/FavoriteButton';
import PlayLaterButton from '../../games/components/PlayLaterButton';
import GameImage from '../../games/components/GameImage';
import { useGames } from '../../games/hooks/useGames';
import GuessField from '../components/GuessField';
import '../styles/radar.css';

const DIFFICULTIES = [
  ['facil', 'Fácil', 'Os jogos mais conhecidos do catálogo'],
  ['normal', 'Normal', 'Mais títulos, capa mais borrada e pontos × 1,5'],
  ['dificil', 'Difícil', 'Jogos menos óbvios e pontos × 2'],
];
const CLUES = {
  ano: 'Ano de lançamento', genero: 'Gênero e tema', plataformas: 'Plataformas', empresas: 'Quem fez',
  sinopse: 'Sinopse censurada', cena: 'Cena do jogo', iniciais: 'Iniciais do título',
};
const points = (value) => value.toLocaleString('pt-BR');
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const yearText = ({ year, yearHint, yearClose }) => yearHint === 'igual' ? `Também é de ${year}`
  : yearHint === 'depois' ? `${yearClose ? 'Pouco depois' : 'Depois'} de ${year}` : `${yearClose ? 'Pouco antes' : 'Antes'} de ${year}`;

function shareText({ status, score, guesses, clues, maxAttempts }) {
  const squares = Array.from({ length: maxAttempts }, (_, index) => !guesses[index] ? '⬛' : guesses[index].correct ? '🟩' : guesses[index].skipped ? '🟪' : '🟥').join('');
  const used = plural(clues.filter((clue) => clue.used).length, 'pista', 'pistas');
  return `Radar Gamer ${squares}\n${status === 'won' ? `Encontrei o jogo no palpite ${guesses.length} de ${maxAttempts}, com ${used}: ${points(score)} pontos.`
    : `O jogo escapou do meu radar, com ${used}.`} Consegue fazer melhor?`;
}

function Match({ match, children }) {
  return <li data-match={match}>{children}<span className="sr-only">{match ? ' (em comum)' : ' (diferente)'}</span></li>;
}

function GuessLog({ guesses }) {
  return <section className="radar-log" aria-labelledby="radar-log-title">
    <h2 id="radar-log-title">Seus palpites</h2>
    <ol reversed>
      {guesses.map((guess, index) => <li key={index} data-correct={guess.correct}>
        {guess.skipped ? <strong>Tentativa pulada</strong> : <>
          <strong>{guess.title}</strong>
          {guess.correct ? <p>É este!</p> : <ul>
            {guess.yearHint && <li data-match={guess.yearHint === 'igual'}>{yearText(guess)}</li>}
            {guess.sameFranchise && <Match match>Mesma série</Match>}
            {guess.sameCompany && <Match match>Mesma empresa</Match>}
            {[...guess.genres, ...guess.platforms].map(({ name, match }) => <Match key={name} match={match}>{name}</Match>)}
          </ul>}
        </>}
      </li>).reverse()}
    </ol>
  </section>;
}

function Clue({ clue, busy, onBuy }) {
  const name = CLUES[clue.id];
  if (!clue.used) return <li><button type="button" className="radar-clue" aria-disabled={busy} onClick={() => onBuy(clue.id)}>
    <span>{name}</span><small>−{points(clue.cost)}<span className="sr-only"> pontos</span></small>
  </button></li>;
  return <li className="radar-clue" data-open data-wide={['sinopse', 'cena'].includes(clue.id) || undefined}>
    <span>{name}</span>
    {clue.id === 'cena' ? <img src={clue.value} alt="Cena do jogo misterioso" width="569" height="320" />
      : <strong className={clue.id === 'iniciais' ? 'radar-initials' : undefined}>{Array.isArray(clue.value) ? clue.value.join(', ') : clue.value ?? 'Indisponível no momento'}</strong>}
  </li>;
}

function Stats({ stats, user, requestLogin }) {
  const values = [
    ['Partidas', stats.played], ['Acertos', `${Math.round(stats.wins * 100 / stats.played)}%`], ['Sequência atual', stats.streak],
    ['Maior sequência', stats.bestStreak], ['Recorde', points(stats.bestScore)], ['Pontos somados', points(stats.totalScore)],
  ];
  return <section className="radar-stats" aria-labelledby="radar-stats-title">
    <div className="radar-stats-heading">
      <h2 id="radar-stats-title">Seu desempenho</h2>
      {!user && <p>Vale neste navegador por 90 dias. <button type="button" onClick={() => requestLogin()}>Entre na conta</button> para guardar seu progresso.</p>}
    </div>
    <dl>{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <details>
      <summary>Últimas partidas</summary>
      <ol>{stats.history.map((item) => <li key={item.finishedAt} data-won={item.won}>
        <Link to={`/jogo/${item.id}`}>{item.title}</Link>
        <span>{DIFFICULTIES.find(([id]) => id === item.difficulty)[1]}</span>
        <span>{item.won ? `${points(item.score)} pontos no palpite ${item.attempts}` : 'Não encontrado'}</span>
      </li>)}</ol>
    </details>
  </section>;
}

export default function RadarGamer() {
  const { user, accountLoading, requestLogin } = useGames();
  const userId = user?.id ?? 0;
  const [round, setRound] = useState(null);
  const [stats, setStats] = useState(null);
  const [pictures, setPictures] = useState([null, null]);
  const [choice, setChoice] = useState(null);
  const [loadedFor, setLoadedFor] = useState(null);
  const [failure, setFailure] = useState(null);
  const [notice, setNotice] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [record, setRecord] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef(null);
  const result = useRef(null);
  const pending = useRef(false);

  const active = round?.status === 'active';
  const won = round?.status === 'won';
  const difficulty = choice ?? round?.difficulty ?? stats?.history[0]?.difficulty ?? 'facil';
  const loading = loadedFor !== userId;

  const receive = useCallback((data) => {
    setRound(data.round);
    setStats(data.stats);
    // The previous mosaic stays underneath while the sharper one is scanned in.
    const next = data.round?.picture;
    if (next) setPictures(([previous, current]) => current === next ? [previous, current] : [current, next]);
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Radar Gamer — BuscaGames';
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = previousTitle; };
  }, []);

  useEffect(() => {
    if (accountLoading) return;
    const controller = new AbortController();
    communityApi('/api/radar', { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      receive(data);
      setFailure(null);
      setLoadedFor(userId);
    }).catch((error) => { if (!controller.signal.aborted) setFailure(error); });
    return () => controller.abort();
  }, [accountLoading, userId, attempt, receive]);

  const finishedId = round && !active ? round.id : null;
  useEffect(() => { if (finishedId) result.current?.focus({ preventScroll: true }); }, [finishedId]);

  async function act(path, body) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setNotice('');
    setLeaving(false);
    try {
      const data = await communityApi(`/api/radar${path}`, { method: 'POST', body });
      const next = data.round;
      setRecord(next.status === 'won' && data.stats.played > 1 && next.score > (stats?.bestScore ?? 0));
      if (path === '/rounds') setPictures([null, null]);
      receive(data);
      setChoice(null);
      setAnnouncement(next.status === 'won' ? `Acertou! O jogo é ${next.answer.title}.` : next.status === 'lost' ? `Fim da rodada. O jogo era ${next.answer.title}.`
        : path === '/guesses' ? `Não foi desta vez. A capa ficou mais nítida. ${plural(next.maxAttempts - next.guesses.length, 'tentativa restante', 'tentativas restantes')}.`
          : path === '/clues' ? `Pista aberta: ${CLUES[body.clue]}.` : 'Nova rodada. A capa está borrada.');
      return true;
    } catch (error) {
      setNotice(error.message);
      // Another tab may have finished this round: show the current state.
      if (error.status === 409) setAttempt((value) => value + 1);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const guess = (gameId) => act('/guesses', { roundId: round.id, gameId });
  const unavailable = failure && [404, 405].includes(failure.status);

  return <>
    <Header />
    <main id="conteudo" tabIndex={-1} className="radar-page">
      <div className="radar-intro page-masthead">
        <h1 tabIndex={-1} ref={heading}>Radar <span>Gamer</span></h1>
        <p>Um jogo do catálogo está escondido atrás da capa. Descubra qual é em até 5 palpites.</p>
      </div>
      <p className="sr-only" role="status" aria-atomic="true">{announcement}</p>
      {failure ? <section className="radar-panel radar-failure" role="alert">
        <h2>{unavailable ? 'O Radar Gamer está sendo preparado' : 'O radar perdeu o sinal'}</h2>
        <p>{unavailable ? 'Este minigame chega em breve. Enquanto isso, deixe a roleta escolher seu próximo jogo.' : failure.message}</p>
        <div className="radar-actions">
          <button type="button" className="btn-ghost" onClick={() => { setFailure(null); setLoadedFor(null); setAttempt((value) => value + 1); }}>Tentar novamente</button>
          {unavailable && <Link className="btn-details" to="/roleta-gamer">Abrir a Roleta Gamer</Link>}
        </div>
      </section> : loading ? <Skeleton variant="form" label="Procurando sua partida…" /> : <>
        <div className="radar-layout">
          <section className="radar-stage" aria-label="Capa misteriosa" data-status={round?.status ?? 'idle'}>
            <div className="radar-screen" data-busy={busy || undefined}>
              {round && pictures[0] && <img src={pictures[0]} alt="" />}
              {round && pictures[1] && <img key={pictures[1]} className="radar-scan" src={pictures[1]}
                alt={active ? `Capa pixelada do jogo misterioso, nitidez ${round.guesses.length + 1} de ${round.maxAttempts}` : ''} />}
              {round && !active && <GameImage className="radar-scan radar-cover" src={round.answer.cover} alt={`Capa de ${round.answer.title}`} />}
              {(!round || (active && !pictures[1])) && <span className="radar-idle" aria-hidden="true">?</span>}
              <span className="radar-beam" key={round ? `${round.id}:${round.guesses.length}:${round.status}` : 'idle'} aria-hidden="true" />
            </div>
            {round && <ol className="radar-attempts" aria-label={`${plural(round.guesses.length, 'tentativa usada', 'tentativas usadas')} de ${round.maxAttempts}`}>
              {Array.from({ length: round.maxAttempts }, (_, index) => <li key={index} data-state={!round.guesses[index] ? 'free' : round.guesses[index].correct ? 'hit' : 'miss'} />)}
            </ol>}
            {active && <p className="radar-worth">
              <span>Acertando agora</span> <strong key={round.worth}>{points(round.worth)} pontos</strong>
              <meter min="0" max={round.missCost * 10} value={round.worth} aria-label="Valor atual da rodada" />
            </p>}
          </section>

          <div className="radar-side">
            {notice && <p className="radar-notice" role="alert">{notice}</p>}
            {active ? <>
              <section className="radar-panel" aria-label="Palpite">
                <GuessField key={round.id} busy={busy} guessed={round.guesses.map(({ id }) => id)} onGuess={guess} />
                <div className="radar-actions">
                  <button type="button" className="btn-ghost" aria-disabled={busy} onClick={() => guess(null)}>
                    {round.guesses.length + 1 < round.maxAttempts ? 'Pular e deixar mais nítida' : 'Pular a última tentativa'}
                  </button>
                  <button type="button" className="btn-ghost" aria-disabled={busy} onBlur={() => setLeaving(false)}
                    onClick={() => leaving ? act('/surrender', { roundId: round.id }) : setLeaving(true)}>{leaving ? 'Confirmar e ver resposta' : 'Desistir'}</button>
                </div>
                <p className="radar-hint">Errar ou pular custa {points(round.missCost)} pontos e melhora a imagem.</p>
              </section>
              <section className="radar-panel" aria-labelledby="radar-clues-title">
                <h2 id="radar-clues-title">Escolha suas pistas</h2>
                <ul className="radar-clues">{round.clues.map((clue) => <Clue key={clue.id} clue={clue} busy={busy}
                  onBuy={(id) => act('/clues', { roundId: round.id, clue: id })} />)}</ul>
              </section>
            </> : <section className="radar-panel radar-result" data-status={round?.status}>
              {round ? <>
                <h2 tabIndex={-1} ref={result}>{!won ? 'Este escapou do radar' : record ? 'Novo recorde!' : 'Você encontrou!'}</h2>
                <div className="radar-answer">
                  <div>
                    <strong>{round.answer.title}</strong>
                    <p>{[round.answer.year, ...round.answer.genres].join(', ')}</p>
                  </div>
                  <div className="game-actions"><PlayLaterButton game={round.answer} /><FavoriteButton game={round.answer} /></div>
                </div>
                {won ? <p className="radar-score"><strong>{points(round.score)}</strong> pontos{stats.streak > 1
                  && <span>{stats.streak} acertos seguidos: bônus de {Math.min(stats.streak - 1, 10) * 5}%</span>}</p>
                  : <p>{round.guesses.some(({ sameFranchise }) => sameFranchise) ? 'Você chegou à série certa. Foi por pouco!'
                    : 'O próximo jogo é outro. Tente abrir uma pista antes de arriscar.'}</p>}
              </> : <>
                <h2>Como funciona</h2>
                <ul className="radar-rules">
                  <li>Você começa com uma capa pixelada. Cada erro deixa a imagem mais nítida.</li>
                  <li>Abra só as pistas que quiser. Cada uma reduz os pontos da rodada.</li>
                  <li>O palpite errado mostra o que ele tem em comum com a resposta.</li>
                </ul>
              </>}
              <fieldset className="radar-difficulty" disabled={busy}>
                <legend>Dificuldade</legend>
                {DIFFICULTIES.map(([id, label, description]) => <label key={id}>
                  <input type="radio" name="radar-difficulty" value={id} checked={difficulty === id} onChange={() => setChoice(id)} />
                  <span><strong>{label}</strong><small>{description}</small></span>
                </label>)}
              </fieldset>
              <div className="radar-actions">
                <button type="button" className="btn-details radar-start" aria-disabled={busy} onClick={() => act('/rounds', { difficulty })}>
                  {busy ? 'Procurando um jogo…' : round ? 'Jogar outra' : 'Começar'}
                </button>
                {round && <>
                  <Link className="btn-ghost" to={`/jogo/${round.answer.id}`}>Ver ficha do jogo</Link>
                  <ShareButton to="/radar-gamer" title="Radar Gamer" text={shareText(round)} label="Compartilhar resultado" />
                </>}
              </div>
            </section>}
            {round?.guesses.length > 0 && <GuessLog guesses={round.guesses} />}
          </div>
        </div>
        {stats?.played > 0 && <Stats stats={stats} user={user} requestLogin={requestLogin} />}
      </>}
    </main>
  </>;
}
