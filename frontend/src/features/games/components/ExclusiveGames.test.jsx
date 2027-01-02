import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { EXCLUSIVES } from "../model/exclusives";
import ExclusiveGames from "./ExclusiveGames";

it("mostra cada exclusivo uma vez para leitores de tela e teclado, apesar da cópia do laço", () => {
  const { container } = render(<MemoryRouter><ExclusiveGames /></MemoryRouter>);
  for (const { label, games } of EXCLUSIVES) {
    const links = within(screen.getByRole("list", { name: `Exclusivos de ${label}` })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(games.map(([id]) => `/jogo/${id}`));
  }
  const ids = EXCLUSIVES.flatMap(({ games }) => games.map(([id]) => id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(screen.getAllByRole("link")).toHaveLength(ids.length);
  for (const link of container.querySelectorAll("[aria-hidden] a")) expect(link).toHaveAttribute("tabindex", "-1");
});

it("pausa e retoma o movimento", () => {
  render(<MemoryRouter><ExclusiveGames /></MemoryRouter>);
  const region = screen.getByRole("region", { name: "Jogos exclusivos" });
  fireEvent.click(screen.getByRole("button", { name: "Pausar movimento" }));
  expect(region).toHaveAttribute("data-paused");
  fireEvent.click(screen.getByRole("button", { name: "Retomar movimento" }));
  expect(region).not.toHaveAttribute("data-paused");
});
