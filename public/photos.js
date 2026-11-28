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
document.querySelector("#year").textContent = new Date().getFullYear();

function renderPhotos(photos) {
  gallery.replaceChildren();
  const list = Array.isArray(photos) ? photos.slice(0, 10) : [];
  emptyState.hidden = list.length > 0;
  gallery.hidden = list.length === 0;
  gallery.classList.toggle("photo-gallery-grid-single", list.length === 1);
  for (const photo of list) {
    const figure = document.createElement("figure");
    figure.className = "photo-gallery-card";
    const image = document.createElement("img");
    image.src = `/api/photos?id=${encodeURIComponent(photo.id)}&v=${encodeURIComponent(photo.updatedAt || "")}`;
    image.alt = photo.title ? `${photo.title} — fotografia do portfólio` : "Fotografia do portfólio do fotógrafo parceiro";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => figure.remove(), { once: true });
    figure.append(image);
    if (photo.title || photo.description) {
      const caption = document.createElement("figcaption");
      if (photo.title) {
        const title = document.createElement("strong");
        title.textContent = photo.title;
        caption.append(title);
      }
      if (photo.description) {
        const description = document.createElement("p");
        description.textContent = photo.description;
        caption.append(description);
      }
      figure.append(caption);
    }
    gallery.append(figure);
  }
}

fetch("/api/photos", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Não foi possível carregar a galeria.");
    return response.json();
  })
  .then((data) => renderPhotos(data.photos))
  .catch(() => renderPhotos([]));
