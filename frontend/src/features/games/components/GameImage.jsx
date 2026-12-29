import { useState } from "react";

export default function GameImage({ src, alt, size = "cover_big_2x", sizes, className, ...props }) {
  const [failure, setFailure] = useState(null);
  // Upgrade stored IGDB URLs too, without waiting for a new catalog import.
  const atSize = name => src?.replace(/^(https:\/\/images\.igdb\.com\/igdb\/image\/upload\/)t_[\w]+\//, `$1t_${name}/`);
  const enhanced = atSize(size);
  const original = failure?.src === src;
  if (!src || (original && failure.unavailable)) {
    return alt ? <div className={`game-image-empty ${className || ""}`} role="img" aria-label={`${alt} — imagem indisponível`}>
      <span aria-hidden="true">◇</span><span>Imagem indisponível</span>
    </div> : null;
  }
  // Com `sizes`, o navegador escolhe a menor capa nítida para a largura e a densidade da tela.
  const responsive = sizes && !original && atSize("cover_big") !== atSize("cover_big_2x")
    ? { sizes, srcSet: `${atSize("cover_big")} 264w, ${atSize("cover_big_2x")} 528w` } : null;
  return <img {...props} {...responsive} className={className} src={original ? src : enhanced} alt={alt} decoding="async"
    onError={() => setFailure({ src, unavailable: original || enhanced === src })} />;
}
