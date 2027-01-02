import { useState } from "react";
import { useGames } from "../hooks/useGames";

const SYMBOLS = [
  ["△", "0px", "-30px", "#4fe3a5"],
  ["○", "30px", "0px", "#ff6b7d"],
  ["✕", "0px", "30px", "#7aa2ff"],
  ["□", "-30px", "0px", "#ff8fd8"],
];

export default function PlayLaterButton({ game, showLabel = false }) {
  const { playLater, togglePlayLater, accountLoading, user } = useGames();
  const [busy, setBusy] = useState(false);
  const [rumbling, setRumbling] = useState(false);
  // The API is published separately from the site: an older one does not send the list.
  if (user && !user.playLater) return null;
  const selected = playLater.includes(game.id);
  const label = selected ? `Remover ${game.title} de Jogar mais tarde` : `Adicionar ${game.title} a Jogar mais tarde`;

  return (
    <button
      type="button"
      className="later-button"
      aria-label={label}
      title={label}
      aria-pressed={selected}
      disabled={busy || accountLoading}
      aria-busy={busy}
      onClick={async () => {
        setRumbling(false);
        setBusy(true);
        try { if (await togglePlayLater(game.id) && !selected) setRumbling(true); }
        finally { setBusy(false); }
      }}
    >
      <span className={`later-visual${rumbling ? " is-rumbling" : ""}`} aria-hidden="true">
        {SYMBOLS.map(([symbol, x, y, color]) => (
          <span className="later-symbol" key={symbol} style={{ "--symbol-x": x, "--symbol-y": y, "--symbol-color": color }}>{symbol}</span>
        ))}
        <span className="later-emoji" onAnimationEnd={() => setRumbling(false)}>🎮</span>
      </span>
      {showLabel && <span className="later-label">Jogar mais tarde</span>}
    </button>
  );
}
