(() => {
  const $ = selector => document.querySelector(selector);
  const file = $("#card-image-file");
  const select = $("#card-image-select");
  const canvas = $("#card-crop-canvas");
  const ctx = canvas.getContext("2d");
  const zoom = $("#card-crop-zoom");
  const controls = $("#card-crop-controls");
  const message = $("#card-image-message");
  const save = $("#card-image-save");
  const reset = $("#card-image-reset");
  let image = null, centerX = 0, centerY = 0, drag = null, sourceUrl = "";
  const ratio = 2.7;
  function crop() {
    const width = Math.min(image.width, image.height * ratio) / Number(zoom.value);
    const height = width / ratio;
    centerX = Math.max(width / 2, Math.min(image.width - width / 2, centerX));
    centerY = Math.max(height / 2, Math.min(image.height - height / 2, centerY));
    return { x: centerX - width / 2, y: centerY - height / 2, width, height };
  }
  function draw(target, width, height) {
    const r = crop();
    target.drawImage(image, r.x, r.y, r.width, r.height, 0, 0, width, height);
  }
  function redraw() { if (image) draw(ctx, canvas.width, canvas.height); }
  function clear() {
    image = null;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = "";
    file.value = "";
    zoom.value = "1";
    controls.hidden = true;
  }
  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    image = null;
    controls.hidden = true;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(chosen);
    const loading = new Image();
    const url = sourceUrl;
    loading.onload = () => {
      if (sourceUrl !== url) return;
      image = loading;
      centerX = image.width / 2;
      centerY = image.height / 2;
      zoom.value = "1";
      controls.hidden = false;
      message.textContent = "";
      redraw();
    };
    loading.onerror = () => { if (sourceUrl === url) message.textContent = "Não foi possível abrir esta imagem."; };
    loading.src = url;
  });
  select.addEventListener("change", () => { clear(); message.textContent = ""; });
  zoom.addEventListener("input", redraw);
  canvas.addEventListener("pointerdown", event => {
    if (!image) return;
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag || !image) return;
    const rect = canvas.getBoundingClientRect();
    const r = crop();
    centerX -= (event.clientX - drag.x) * r.width / rect.width;
    centerY -= (event.clientY - drag.y) * r.height / rect.height;
    drag = { x: event.clientX, y: event.clientY };
    redraw();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(name, () => { drag = null; });
  }
  async function submit(action, data) {
    save.disabled = reset.disabled = select.disabled = file.disabled = true;
    try {
      const response = await fetch("/api/admin?action=" + action, {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
      clear();
      message.textContent = action === "card-image-reset" ? "Imagem original restaurada." : "Imagem atualizada.";
    } catch (error) { message.textContent = error.message; }
    finally { save.disabled = reset.disabled = select.disabled = file.disabled = false; }
  }
  save.addEventListener("click", () => {
    if (!image) return;
    const output = document.createElement("canvas");
    output.width = 1620;
    output.height = 600;
    draw(output.getContext("2d"), output.width, output.height);
    let data = output.toDataURL("image/jpeg", 0.86);
    for (let quality = 0.76; data.length > 3400000 && quality >= 0.36; quality -= 0.1) {
      data = output.toDataURL("image/jpeg", quality);
    }
    submit("card-image-update", { cardId: select.value, jpeg: data.split(",")[1] });
  });
  reset.addEventListener("click", () => {
    if (confirm("Restaurar a imagem original deste cartão?")) {
      submit("card-image-reset", { cardId: select.value });
    }
  });
})();
