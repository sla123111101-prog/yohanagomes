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

function renderVideoGrid(section, videos) {
  const grid = document.createElement("div");
  grid.className = "video-page-grid";
  const navigation = document.createElement("div");
  navigation.className = "video-grid-nav";
  const previous = document.createElement("button");
  const next = document.createElement("button");
  const counter = document.createElement("span");
  previous.type = next.type = "button";
  previous.textContent = "←";
  next.textContent = "→";
  previous.setAttribute("aria-label", "Vídeos anteriores");
  next.setAttribute("aria-label", "Próximos vídeos");
  counter.setAttribute("aria-live", "polite");
  navigation.append(previous, counter, next);
  section.append(grid, navigation);
  let capacity = 0;
  let page = 0;

  function draw() {
    const pages = Math.ceil(videos.length / capacity);
    page = Math.min(page, pages - 1);
    grid.querySelectorAll("video").forEach(video => video.pause());
    grid.replaceChildren();
    grid.style.setProperty("--columns", Math.min(capacity, videos.length));
    for (const item of videos.slice(page * capacity, (page + 1) * capacity)) {
      const card = document.createElement("article");
      card.className = "video-grid-card";
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.src = item.src || ("/api/media?id=" + encodeURIComponent(item.id) + "&v=" + encodeURIComponent(item.updatedAt || ""));
      const title = document.createElement("h3");
      title.textContent = item.title || "Vídeo";
      card.append(video, title);
      grid.append(card);
    }
    navigation.hidden = pages <= 1;
    counter.textContent = (page + 1) + " / " + pages;
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
  }
  function resize() {
    const width = grid.getBoundingClientRect().width;
    if (!width) return;
    const columns = Math.max(1, Math.floor((width + 20) / 280));
    if (columns === capacity) return;
    const firstVisible = page * capacity;
    capacity = columns;
    page = Math.floor(firstVisible / capacity);
    draw();
  }
  previous.addEventListener("click", () => { if (page > 0) { page--; draw(); } });
  next.addEventListener("click", () => { if ((page + 1) * capacity < videos.length) { page++; draw(); } });
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(grid);
  } else {
    window.addEventListener("resize", resize);
  }
  resize();
}

function renderPage(data) {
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
      container.append(section);
      renderVideoGrid(section, videos);
    }
    if (!published) container.textContent = "Novos vídeos serão publicados em breve.";
}

fetch("/api/admin?action=public-status", { cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error("Falha ao carregar");
    return response.json();
  })
  .then(renderPage)
  .catch(async () => {
    try {
      const { STATIC_NICHES, STATIC_VIDEOS } = await import("/static-videos.js");
      renderPage({ niches: STATIC_NICHES, videos: STATIC_VIDEOS });
    } catch {
      status.textContent = "Não foi possível carregar os vídeos. Tente novamente mais tarde.";
    }
  });
