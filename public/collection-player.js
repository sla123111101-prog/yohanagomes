window.CollectionPlayer = function (container, videos) {
  if (!videos.length) return;
  let index = 0;
  const wrap = document.createElement("div");
  wrap.className = "collection-player";
  const stage = document.createElement("div");
  stage.className = "collection-stage";
  const video = document.createElement("video");
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  stage.append(video);
  const bar = document.createElement("div");
  bar.className = "collection-bar";
  const title = document.createElement("strong");
  const controls = document.createElement("div");
  controls.className = "collection-controls";
  const previous = document.createElement("button");
  const next = document.createElement("button");
  const count = document.createElement("span");
  for (const [button, label, symbol] of [[previous, "Vídeo anterior", "←"], [next, "Próximo vídeo", "→"]]) {
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.textContent = symbol;
  }
  function show(i) {
    index = (i + videos.length) % videos.length;
    const item = videos[index];
    video.pause();
    video.src = item.src || ("/api/media?id=" + encodeURIComponent(item.id) + "&v=" + encodeURIComponent(item.updatedAt || ""));
    title.textContent = item.title || "Vídeo";
    count.textContent = (index + 1) + " / " + videos.length;
  }
  previous.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  controls.append(previous, count, next);
  controls.hidden = videos.length < 2;
  bar.append(title, controls);
  wrap.append(stage, bar);
  container.append(wrap);
  show(0);
};
