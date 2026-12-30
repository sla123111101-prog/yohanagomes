const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
menuButton?.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  mainNav?.classList.toggle("open", open);
});
mainNav?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  mainNav.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}));

const gallery = document.querySelector("#photo-gallery");
const emptyState = document.querySelector("#photo-empty");
document.querySelector("#year").textContent = 2027;

const editorialStories = [
  ["Retratos com presença", "Imagens que apresentam as pessoas por trás da marca com naturalidade e personalidade."],
  ["Produtos em primeiro plano", "Luz e composição destacam formas, materiais e detalhes de cada produto."],
  ["Cenas que contam histórias", "A fotografia aproxima marcas do cotidiano e cria imagens fáceis de reconhecer."],
  ["Beleza em cada detalhe", "Texturas, cores e enquadramentos constroem uma linguagem visual para projetos de beleza."],
  ["A identidade mora nos detalhes", "Um olhar atento valoriza acabamentos e elementos que tornam cada marca única."],
  ["Um cenário para cada ideia", "Locações e composição ajudam a traduzir o conceito de cada produção."],
  ["Movimento que dá vida à imagem", "Registros espontâneos capturam gestos e momentos com ritmo e intenção."],
  ["Luz natural, olhar autoral", "A luz e o ambiente criam imagens acolhedoras, sem perder a força da marca."],
  ["Conceito em cada enquadramento", "Da referência à imagem final, cada escolha visual acompanha a proposta da campanha."],
  ["Sua próxima campanha em imagens", "Um portfólio aberto a novas ideias, projetos e narrativas visuais para marcas."]
];
const photographerInstagram = document.querySelector("#photographer-instagram");

function renderPhotos(photos) {
  gallery.replaceChildren();
  const list = Array.isArray(photos) ? photos : [];
  emptyState.hidden = list.length > 0;
  gallery.hidden = list.length === 0;
  list.forEach((photo, index) => {
    const slot = Math.max(1, Number(photo.slot) || index + 1);
    const story = editorialStories[slot - 1];
    const [titleText, descriptionText] = [
      photo.title || story?.[0] || photo.name?.replace(/\.[^.]+$/, "") || `Fotografia ${index + 1}`,
      photo.description || (!photo.title ? story?.[1] : "") || "",
    ];
    const article = document.createElement("article");
    article.className = "photo-story";
    const figure = document.createElement("figure");
    figure.className = "photo-story-image";
    const image = document.createElement("img");
    image.src = `/api/photos?id=${encodeURIComponent(photo.id)}&v=${encodeURIComponent(photo.updatedAt || "")}`;
    image.alt = titleText;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("load", () => {
      figure.style.setProperty("--photo-ratio", `${image.naturalWidth} / ${image.naturalHeight}`);
    }, { once: true });
    image.addEventListener("error", () => article.remove(), { once: true });
    figure.append(image);
    const figureIndex = document.createElement("figcaption");
    figureIndex.textContent = `PORTFÓLIO FOTOGRÁFICO · ${String(slot).padStart(2, "0")}`;
    figure.append(figureIndex);
    const copy = document.createElement("div");
    copy.className = "photo-story-copy";
    const eyebrow = document.createElement("p");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = `FOTOGRAFIA ${String(index + 1).padStart(2, "0")} / ${list.length}`;
    const title = document.createElement("h2");
    title.textContent = titleText;
    const description = document.createElement("p");
    description.textContent = descriptionText;
    copy.append(eyebrow, title, description);
    article.append(figure, copy);
    gallery.append(article);
  });
}

fetch("/api/photos", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Não foi possível carregar a galeria.");
    return response.json();
  })
  .then((data) => {
    renderPhotos(data.photos);
    if (data.photographerInstagram) {
      photographerInstagram.href = data.photographerInstagram;
      const handle = new URL(data.photographerInstagram).pathname.split("/").filter(Boolean)[0];
      photographerInstagram.textContent = `Instagram · @${handle}`;
      const arrow = document.createElement("span");
      arrow.className = "external-arrow";
      arrow.setAttribute("aria-hidden", "true");
      photographerInstagram.append(arrow);
      photographerInstagram.hidden = false;
    }
  })
  .catch(() => renderPhotos([]));
