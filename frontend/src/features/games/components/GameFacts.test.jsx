import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import GameFacts from "./GameFacts";

const game = {
  id: "igdb-1", title: "Jogo base: Edição", type: "Jogo base", releaseDate: "2015-05-19", source: "IGDB",
  sourceUrl: "https://www.igdb.com/games/test", sourceRating: 92.7488, sourceRatingCount: 5617, companies: ["Estúdio A", "Editora B", "Estúdio A"],
  relatedIds: [], related: [], parentId: null, parent: null,
};
const addons = (count) => Array.from({ length: count }, (_, index) => ({
  id: `igdb-${index + 10}`, title: `Jogo base: Edição - Parte ${index + 1}`, type: "Expansão", year: 2016, cover: "",
}));
const show = (patch) => render(<MemoryRouter><GameFacts game={{ ...game, ...patch }} /></MemoryRouter>);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("mostra nota, avaliações, lançamento e empresas sem repetição", () => {
  show();
  expect(screen.getByText("92,7")).toBeInTheDocument();
  expect(screen.getByText("5.617 avaliações")).toBeInTheDocument();
  expect(screen.getByText("19/05/2015")).toBeInTheDocument();
  expect(screen.getAllByText(/Estúdio A/)).toHaveLength(1);
  expect(screen.getByRole("link", { name: "Ver fonte na IGDB (abre em nova aba)" })).toHaveAttribute("href", game.sourceUrl);
  expect(screen.queryByRole("heading", { name: /DLCs/ })).not.toBeInTheDocument();
});

it("nomeia os conteúdos sem repetir o jogo base e recolhe os excedentes", () => {
  const { container } = show({ related: addons(8) });
  expect(screen.getByRole("heading", { name: "DLCs e expansões 8" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /^Parte 1/ })).toHaveAttribute("href", "/jogo/igdb-10");
  const more = container.querySelector("details");
  expect(more).not.toHaveAttribute("open");
  expect(within(more).getByText("Mostrar mais 4")).toBeInTheDocument();
  expect(more.querySelectorAll("a")).toHaveLength(4);
});

it("não recolhe um único conteúdo e mantém títulos que não começam pelo jogo base", () => {
  const { container } = show({ related: [...addons(4), { ...addons(1)[0], id: "igdb-90", title: "Título independente" }] });
  expect(container.querySelector("details")).toBeNull();
  expect(screen.getByRole("link", { name: /Título independente/ })).toBeInTheDocument();
});

it("leva ao jogo base e informa dados ausentes", () => {
  show({ parentId: "igdb-7", parent: { id: "igdb-7", title: "Original", type: "Jogo base", year: 2010, cover: "" }, sourceRating: null, releaseDate: null, companies: [] });
  expect(screen.getByRole("link", { name: /Original/ })).toHaveAttribute("href", "/jogo/igdb-7");
  expect(screen.getByText("Ainda sem nota na IGDB.")).toBeInTheDocument();
  expect(screen.getByText("Data não informada")).toBeInTheDocument();
  expect(screen.getByText("Não informadas")).toBeInTheDocument();
});

it("carrega a barra da nota uma única vez, ao entrar na tela", () => {
  let enter;
  const disconnect = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback) { enter = callback; }
    observe() {}
    disconnect() { disconnect(); }
  });
  const { container } = show();
  const meter = container.querySelector(".facts-meter");
  expect(meter).toHaveAttribute("data-charge", "waiting");
  act(() => enter([{ isIntersecting: false }]));
  expect(meter).toHaveAttribute("data-charge", "waiting");
  act(() => enter([{ isIntersecting: true }]));
  expect(meter).toHaveAttribute("data-charge", "done");
  expect(disconnect).toHaveBeenCalled();
});
