import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import FeaturedGame from "./FeaturedGame";

vi.mock("../hooks/useCatalog", () => ({ useCatalog: () => ({ data: null }) }));

it("mantém GTA VI com informações editoriais sem depender da API ou de um contador", () => {
  render(<MemoryRouter><FeaturedGame /></MemoryRouter>);
  expect(screen.getByRole("region", { name: "Destaque da vez: Grand Theft Auto VI" })).toBeInTheDocument();
  expect(screen.getByText("Jason & Lucia")).toBeInTheDocument();
  expect(screen.getByText("Além de Vice City")).toBeInTheDocument();
  expect(screen.queryByRole("timer")).not.toBeInTheDocument();
});

it("carrega a música apenas ao abrir o player e permite encerrá-la", () => {
  render(<MemoryRouter><FeaturedGame cookiesAccepted /></MemoryRouter>);
  expect(screen.queryByTitle("Flower In A Hurricane — YouTube")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Ouvir a música/ }));
  expect(screen.getByTitle("Flower In A Hurricane — YouTube")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/5dPwBWvmcbQ?autoplay=1&playsinline=1");
  fireEvent.click(screen.getByRole("button", { name: "Fechar player" }));
  expect(screen.queryByTitle("Flower In A Hurricane — YouTube")).not.toBeInTheDocument();
});

it("troca entre os trailers e exige consentimento antes de montar o player", () => {
  const { rerender } = render(<MemoryRouter><FeaturedGame /></MemoryRouter>);
  const tracks = screen.getByRole("combobox", { name: "A trilha do destaque" });
  fireEvent.change(tracks, { target: { value: "1" } });
  expect(screen.getByText(/Tom Petty/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Ouvir no trailer 1" }));
  expect(screen.queryByTitle("GTA VI — Trailer 1 — YouTube")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Assistir no YouTube/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=QdBZY2fkU-0");

  rerender(<MemoryRouter><FeaturedGame cookiesAccepted /></MemoryRouter>);
  expect(screen.getByTitle("GTA VI — Trailer 1 — YouTube")).toBeInTheDocument();
  fireEvent.change(tracks, { target: { value: "2" } });
  expect(screen.queryByTitle("GTA VI — Trailer 1 — YouTube")).not.toBeInTheDocument();
  expect(screen.queryByTitle("GTA VI — Trailer 2 — YouTube")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Ouvir no trailer 2" }));
  expect(screen.getByTitle("GTA VI — Trailer 2 — YouTube")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/VQRLujxTm3c?autoplay=1&playsinline=1");
});
