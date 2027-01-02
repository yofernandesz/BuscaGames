import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GamesContext } from "../context/GamesContext";
import { countdown } from "../model/newYear";
import FeaturedGame from "./FeaturedGame";

const catalog = vi.hoisted(() => ({ data: null }));
vi.mock("../hooks/useCatalog", () => ({ useCatalog: () => catalog }));

beforeEach(() => { catalog.data = null; vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 1, 12) }); });
afterEach(() => vi.useRealTimers());

const renderFeatured = (props) => render(<MemoryRouter><GamesContext value={{ playLater: [] }}><FeaturedGame {...props} /></GamesContext></MemoryRouter>);

it("conta os dias do calendário local até o lançamento", () => {
  expect(countdown("2027-01-15", new Date(2027, 0, 1, 23, 59))).toBe("Faltam 14 dias");
  expect(countdown("2027-01-15", new Date(2027, 0, 14, 0, 1))).toBe("Falta 1 dia");
  expect(countdown("2027-01-15", new Date(2027, 0, 15, 23, 59))).toBe("Lança hoje");
  expect(countdown("2027-01-15", new Date(2027, 0, 16))).toBe("Já disponível");
});

it("abre no próximo lançamento sem depender da API e troca de jogo pela linha do tempo", () => {
  renderFeatured();
  expect(screen.getByRole("region", { name: "Destaque da vez: lançamentos de 2027" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Feliz 2027" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Stranger Than Heaven" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Fable/ }));
  expect(screen.getByRole("heading", { name: "Fable" })).toBeInTheDocument();
  expect(screen.getByText("Faltam 53 dias")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Fable$/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("link", { name: "Ver ficha do jogo" })).toHaveAttribute("href", "/jogo/igdb-92550");
});

it("avança para o próximo jogo depois que o primeiro é lançado", () => {
  vi.setSystemTime(new Date(2027, 0, 16));
  renderFeatured();
  expect(screen.getByRole("heading", { name: "Metro 2039" })).toBeInTheDocument();
});

it("usa a data do catálogo quando o lançamento é adiado", () => {
  catalog.data = { id: "igdb-325599", releaseDate: "2027-01-31" };
  renderFeatured();
  expect(screen.getByText("Faltam 30 dias")).toBeInTheDocument();
});

it("carrega o trailer apenas ao abrir e o encerra ao fechar ou trocar de jogo", () => {
  renderFeatured({ cookiesAccepted: true });
  const title = "Trailer de Stranger Than Heaven — YouTube";
  expect(screen.queryByTitle(title)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Assistir ao trailer" }));
  expect(screen.getByTitle(title)).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/fyZValRQPoY?autoplay=1&playsinline=1");
  fireEvent.click(screen.getByRole("button", { name: "Fechar trailer" }));
  expect(screen.queryByTitle(title)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Assistir ao trailer" }));
  fireEvent.click(screen.getByRole("button", { name: /Exodus/ }));
  expect(screen.queryByTitle(/^Trailer de/)).not.toBeInTheDocument();
});

it("exige consentimento antes de montar o player", () => {
  renderFeatured();
  fireEvent.click(screen.getByRole("button", { name: "Assistir ao trailer" }));
  expect(screen.queryByTitle(/^Trailer de/)).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Assistir no YouTube/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=fyZValRQPoY");
});

it("pausa os efeitos e volta a animar ao soltar fogos", () => {
  renderFeatured();
  const region = screen.getByRole("region", { name: /Destaque da vez/ });
  fireEvent.click(screen.getByRole("button", { name: "Pausar efeitos" }));
  expect(region).toHaveAttribute("data-paused");
  fireEvent.click(screen.getByRole("button", { name: "Soltar fogos" }));
  expect(region).not.toHaveAttribute("data-paused");
});
