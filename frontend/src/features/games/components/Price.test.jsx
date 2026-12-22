import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { readRoster, saveRoster } from "../model/roulette";
import Price from "./Price";

it("exibe oferta em reais, desconto, loja e data; diferencia gratuito de promoção a zero", () => {
  const game = { price: 59.97, priceInitial: 199.9, priceCurrency: "BRL", priceStatus: "ready",
    priceSource: "https://store.steampowered.com/app/1091500/?cc=br&l=brazilian", priceCheckedAt: "2026-10-26T01:00:00Z" };
  const view = render(<Price game={game} />);
  expect(screen.getByText(/59,97/)).toBeInTheDocument();
  expect(screen.getByLabelText("Desconto de 70%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Conferir na Steam/ })).toHaveAttribute("href", game.priceSource);
  expect(screen.getByText("Steam Brasil · PC")).toBeInTheDocument();
  expect(screen.getByText(/Consultado em/)).toBeInTheDocument();
  view.rerender(<Price game={{ ...game, price: 0, priceInitial: 0, priceIsFree: true }} />);
  expect(screen.getByText("Grátis")).toBeInTheDocument();
  view.rerender(<Price game={{ ...game, price: 0, priceIsFree: false }} />);
  expect(screen.queryByText("Grátis")).not.toBeInTheDocument();
  expect(screen.getByText(/0,00/)).toBeInTheDocument();
  view.rerender(<Price game={{ ...game, priceStatus: "stale" }} />);
  expect(screen.getByText(/Último preço/)).toBeInTheDocument();
  expect(screen.queryByLabelText("Desconto de 70%")).not.toBeInTheDocument();
});

it("mantém a Steam sem oferta em reais e explica falha temporária com recuperação", () => {
  const game = { price: null, priceSource: "https://store.steampowered.com/app/1/", priceStatus: "unavailable", title: "GTA" };
  const view = render(<Price game={game} />, { wrapper: MemoryRouter });
  expect(screen.getByText("Vale a jogada?")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Pôr na roleta/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Conferir na Steam/ })).toHaveAttribute("target", "_blank");
  view.rerender(<Price game={{ ...game, priceStatus: "error", priceRetryAt: "2099-01-01T00:00:00Z" }} />);
  expect(screen.getByText("Consulta temporariamente indisponível")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByText(/Nova tentativa a partir de/)).toBeInTheDocument();
  view.rerender(<Price game={{ ...game, priceSource: "https://evil.test/app/1/" }} />);
  expect(screen.queryByRole("link", { name: /Conferir na Steam/ })).not.toBeInTheDocument();
});

it("não inventa preços nem apresenta dados inválidos ou de outra moeda como grátis", () => {
  const view = render(<Price game={{ price: null, priceStatus: "pending" }} />, { wrapper: MemoryRouter });
  expect(screen.getByText("Consultando preço...")).toBeInTheDocument();
  for (const game of [{ price: null }, { price: NaN }, { price: -1 }, { price: 10, priceCurrency: "USD" }, { price: "0" }]) {
    view.rerender(<Price game={game} />);
    expect(screen.getByText("Vale a jogada?")).toBeInTheDocument();
    expect(screen.queryByText("Grátis")).not.toBeInTheDocument();
  }
});

it("oferece vídeo e roleta para jogo sem preço, sem duplicar nem passar do limite", () => {
  saveRoster([]);
  const show = (title) => render(<MemoryRouter><Price game={{ id: title, title, price: null, priceStatus: "no_source" }} /></MemoryRouter>);
  const view = show("Mario & Luigi");
  expect(screen.getByRole("link", { name: /Ver em ação/ })).toHaveAttribute("href", "https://www.youtube.com/results?search_query=Mario+%26+Luigi+trailer+gameplay");
  expect(screen.queryByRole("link", { name: /Abrir a roleta/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Pôr na roleta/ }));
  fireEvent.click(screen.getByRole("button", { name: /Na roleta/ }));
  expect(screen.getByRole("status")).toHaveTextContent("Na roleta: 1 de 6 jogos.");
  expect(screen.getByRole("link", { name: /Abrir a roleta/ })).toHaveAttribute("href", "/roleta-gamer");
  expect(readRoster().map((game) => game.title)).toEqual(["Mario & Luigi"]);
  view.unmount();
  saveRoster(Array.from({ length: 6 }, (_, id) => ({ id, title: `Jogo ${id}` })));
  show("Zelda");
  fireEvent.click(screen.getByRole("button", { name: /Pôr na roleta/ }));
  expect(screen.getByRole("status")).toHaveTextContent("A roleta já tem 6 jogos.");
  expect(readRoster()).toHaveLength(6);
  saveRoster([]);
});
