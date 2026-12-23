import { useState } from "react";
import { useHref } from "react-router-dom";

export default function ShareButton({ to, title, label, text }) {
  const href = useHref(to);
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(href, window.location.href).href;
    setCopied(false);
    if (navigator.share) {
      try {
        await navigator.share({ title, url, ...(text && { text }) });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text ? `${text}\n${url}` : url);
      setCopied(true);
    } catch {
      window.prompt(text ? "Copie o resultado para compartilhar" : "Copie o link para compartilhar", text ? `${text} ${url}` : url);
    }
  }

  return <div className="share-action">
    <button type="button" className="btn-ghost" onClick={share}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="m8 11 8-5M8 13l8 5" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="5" r="3" /><circle cx="18" cy="19" r="3" />
      </svg>
      {label}
    </button>
    <span role="status">{copied && (text ? "Resultado copiado!" : "Link copiado!")}</span>
  </div>;
}
