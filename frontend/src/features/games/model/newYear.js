// Dates checked on IGDB and Steam on 2027-01-01; the selected game follows the catalog date.
// shortcut: the strip keeps these dates for unselected games, update here if one is delayed.
export const RELEASES = [
  { id: "igdb-325599", title: "Stranger Than Heaven", date: "2027-01-15", cover: "cobu6l", trailer: "fyZValRQPoY",
    studio: "Ryu Ga Gotoku Studio", platforms: "PS5, Xbox Series X|S e PC",
    pitch: "Cinco cidades, cinco épocas do Japão e homens que passam cinquenta anos à procura de um lar." },
  { id: "igdb-398225", title: "Metro 2039", date: "2027-02-04", cover: "cobxor", trailer: "MSdghdelbAw",
    studio: "4A Games", platforms: "PS5, Xbox Series X|S e PC",
    pitch: "De volta aos túneis de uma Moscou em ruínas, no meio da guerra pela alma do Metro." },
  { id: "igdb-381235", title: "Tomb Raider: Legacy of Atlantis", date: "2027-02-12", cover: "cob1kg", trailer: "20nHyJp64bA",
    studio: "Crystal Dynamics e Flying Wild Hog", platforms: "PS5, Xbox Series X|S, Switch 2 e PC",
    pitch: "A primeira aventura de Lara Croft, recriada, em busca dos segredos perdidos de Atlântida." },
  { id: "igdb-92550", title: "Fable", date: "2027-02-23", cover: "cobc6d", trailer: "3iW1i78zFvk",
    studio: "Playground Games", platforms: "PS5, Xbox Series X|S e PC",
    pitch: "Um RPG de mundo aberto em que a reputação chega antes de você e o final feliz não é garantido." },
  { id: "igdb-279621", title: "Exodus", date: "2027-04-07", cover: "coaott", trailer: "WAKAZNQuLqw",
    studio: "Archetype Entertainment", platforms: "PS5, Xbox Series X|S e PC",
    pitch: "Torne-se um Viajante e cruze mundos devastados pelo tempo para salvar a humanidade." },
  { id: "igdb-139807", title: "Injustice 3", date: "2027-04-27", cover: "codxde", trailer: "RIhLqlL8yV8",
    studio: "NetherRealm Studios", platforms: "PS5, Xbox Series X|S, Switch 2 e PC",
    pitch: "Superman domina o mundo. Batman reúne heróis e vilões para uma última tentativa de detê-lo." },
];

// Calendar days in the visitor's time zone, so the count turns at their midnight.
export function daysUntil(date, now = new Date()) {
  return Math.round((Date.parse(date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

export function countdown(date, now) {
  const days = daysUntil(date, now);
  if (days < 0) return "Já disponível";
  if (days === 0) return "Lança hoje";
  return days === 1 ? "Falta 1 dia" : `Faltam ${days} dias`;
}
