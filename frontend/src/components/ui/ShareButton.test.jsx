import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter, HashRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ShareButton from "./ShareButton";

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("compartilha o jogo exato pelo menu do dispositivo", () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share });
  window.history.replaceState(null, "", "/jogo/igdb-123#comentarios");
  render(<BrowserRouter><ShareButton to="/jogo/igdb-123" title="Jogo" label="Compartilhar jogo" /></BrowserRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Compartilhar jogo" }));
  expect(share).toHaveBeenCalledWith({ title: "Jogo", url: window.location.origin + "/jogo/igdb-123" });
});

it("copia o perfil público preservando a pasta da publicação com HashRouter", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  window.history.replaceState(null, "", "/BuscaGames/#/perfil");
  render(<HashRouter><ShareButton to="/perfil/42" title="Ana" label="Compartilhar perfil" /></HashRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Compartilhar perfil" }));
  expect(await screen.findByText("Link copiado!")).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(window.location.origin + "/BuscaGames/#/perfil/42");
});
