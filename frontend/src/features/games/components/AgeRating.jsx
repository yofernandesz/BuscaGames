import "../styles/age-rating.css";
import { resolveAgeRating } from "../../../../../shared/ageRatings.mjs";

export default function AgeRating({ game, variant = "compact" }) {
  const rating = resolveAgeRating(game?.id, game?.ageRating);
  const known = Number.isInteger(rating?.age);
  const age = known ? rating.age : undefined;
  const everyone = rating?.system === "ESRB";
  const label = age === 0 ? (everyone ? "Todas as idades" : "Livre") : `${age} anos`;

  return (
    <span className={`age-rating age-rating--${variant}`} data-age={age}>
      {known && <span className="age-rating-mark" aria-hidden="true">{age === 0 ? (everyone ? "E" : "L") : age}</span>}
      <span className="age-rating-copy">
        {variant !== "compact" && <span className="age-rating-caption">Classificação indicativa</span>}
        {known ? (
          <span>
            {variant === "compact" ? <span className="sr-only">Classificação indicativa: {label} · </span> : `${label} · `}
            {rating.system}
          </span>
        ) : (variant === "compact" ? "Classificação não informada" : "Não informada")}
      </span>
    </span>
  );
}
