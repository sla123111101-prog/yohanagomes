export const HOME_TOPICS = [
  { id: "intro", name: "Abertura · Yohana em cena" },
  { id: "sobre", name: "01 · Sobre mim" },
  { id: "trabalhos", name: "02 · Portfólio" },
  { id: "fotografias", name: "Fotografia profissional" },
  { id: "audiencia", name: "03 · Audiência" },
  { id: "servicos", name: "04 · Como trabalhar juntos" },
  { id: "contato", name: "Contato" },
];

export function videoDestination(video) {
  return video.collectionId || "home:intro";
}
