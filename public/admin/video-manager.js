(() => {
  let niches = [], topics = [], videos = [], destination = "";
  const $ = selector => document.querySelector(selector);
  const destinations = () => [
    ...topics.map(t => ({ id: "home:" + t.id, name: t.name })),
    ...niches.map(n => ({ id: "niche:" + n.id, name: n.name })),
  ];
  const videoDest = v => v.collectionId || "home:intro";
  function open(id) {
    destination = id;
    render();
    if (id) $("#destination-detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function buttons(container, items) {
    container.replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "destination-button";
      button.textContent = item.name + " · " + videos.filter(v => videoDest(v) === item.id).length;
      button.setAttribute("aria-pressed", String(destination === item.id));
      button.addEventListener("click", () => open(item.id));
      container.append(button);
    }
  }
  function render() {
    buttons($("#home-destinations"), topics.map(t => ({ id: "home:" + t.id, name: t.name })));
    buttons($("#niche-destinations"), niches.map(n => ({ id: "niche:" + n.id, name: n.name })));
    const chosen = destinations().find(d => d.id === destination);
    $("#destination-detail").hidden = !chosen;
    $("#upload-form").hidden = !chosen;
    if (!chosen) return;
    $("#destination-title").textContent = chosen.name;
    const list = videos.filter(v => videoDest(v) === destination);
    $("#video-count").textContent = list.length + " vídeo(s)";
    $("#delete-niche").hidden = !destination.startsWith("niche:");
    $("#rename-niche").hidden = !destination.startsWith("niche:");
    $("#delete-niche").disabled = list.length > 0;
    $("#delete-niche").title = list.length ? "Mova ou remova os vídeos antes de excluir." : "";
    const container = $("#video-list");
    container.replaceChildren();
    if (!list.length) {
      const empty = document.createElement("p");
      empty.textContent = "Nenhum vídeo neste destino. Adicione um abaixo.";
      container.append(empty);
    }
    for (const video of list) {
      const row = document.createElement("div");
      row.className = "managed-video";
      const title = document.createElement("strong");
      title.textContent = video.title || video.name;
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Mover " + title.textContent);
      const placeholder = new Option("Mover para…", "");
      select.add(placeholder);
      for (const d of destinations()) if (d.id !== destination) select.add(new Option(d.name, d.id));
      select.addEventListener("change", async () => {
        if (!select.value) return;
        select.disabled = true;
        try {
          const result = await post("video-move", { id: video.id, collectionId: select.value });
          renderDashboard(result.videos, setupConfiguredNow);
          showNotice("Vídeo movido.", "success");
        } catch (error) { showNotice(error.message); select.value = ""; }
        finally { select.disabled = false; }
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "quiet-button danger";
      remove.textContent = "Remover";
      remove.addEventListener("click", async () => {
        if (!confirm("Remover este vídeo do site?")) return;
        remove.disabled = true;
        try {
          const result = await post("video-delete", { id: video.id });
          renderDashboard(result.videos, setupConfiguredNow);
          showNotice("Vídeo removido.", "success");
        } catch (error) { showNotice(error.message); remove.disabled = false; }
      });
      row.append(title, select, remove);
      container.append(row);
    }
  }
  $("#close-destination").addEventListener("click", () => open(""));
  $("#niche-form").addEventListener("submit", async event => {
    event.preventDefault();
    const input = $("#niche-name");
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    try {
      const result = await post("niche-create", { name: input.value.trim() });
      niches = result.niches;
      input.value = "";
      open("niche:" + niches[niches.length - 1].id);
      showNotice("Nicho criado.", "success");
    } catch (error) { showNotice(error.message); }
    finally { button.disabled = false; }
  });
  $("#rename-niche").addEventListener("click", async () => {
    if (!destination.startsWith("niche:")) return;
    const id = destination.slice(6);
    const name = prompt("Novo nome do nicho", niches.find(n => n.id === id)?.name || "");
    if (name === null) return;
    try {
      const result = await post("niche-rename", { id, name: name.trim() });
      niches = result.niches;
      render();
      showNotice("Nicho renomeado.", "success");
    } catch (error) { showNotice(error.message); }
  });
  $("#delete-niche").addEventListener("click", async () => {
    if (!destination.startsWith("niche:") || !confirm("Excluir este nicho vazio?")) return;
    try {
      const result = await post("niche-delete", { id: destination.slice(6) });
      niches = result.niches;
      open("");
      showNotice("Nicho excluído.", "success");
    } catch (error) { showNotice(error.message); }
  });
  window.VideoManager = {
    setCatalog(n, t) { niches = n; topics = t; },
    updateVideos(v) { videos = v; render(); },
    selected() { return destination; },
  };
})();
