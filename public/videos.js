const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector(".main-nav");
toggle?.addEventListener("click", () => {
  const open = toggle.getAttribute("aria-expanded") !== "true";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  nav.classList.toggle("open", open);
});
nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("open");
  toggle.setAttribute("aria-expanded", "false");
}));
const container = document.querySelector("#video-niches");
const status = document.querySelector("#video-page-status");
fetch("/api/admin?action=public-status", { cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error("Falha ao carregar");
    return response.json();
  })
  .then(data => {
    status.remove();
    let published = 0;
    for (const niche of data.niches || []) {
      const videos = (data.videos || []).filter(v => v.collectionId === "niche:" + niche.id);
      if (!videos.length) continue;
      published++;
      const section = document.createElement("section");
      section.className = "niche-section";
      const heading = document.createElement("h2");
      heading.textContent = niche.name;
      section.append(heading);
      window.CollectionPlayer(section, videos);
      container.append(section);
    }
    if (!published) container.textContent = "Novos vídeos serão publicados em breve.";
  })
  .catch(() => { status.textContent = "Não foi possível carregar os vídeos. Tente novamente mais tarde."; });
