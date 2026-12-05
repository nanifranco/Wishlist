(() => {
  const items = (window.WISHLIST || []).map((it, i) => ({
    id: i,
    nombre: it.nombre || "Sin nombre",
    categoria: it.categoria || "Otros",
    precio: typeof it.precio === "number" ? it.precio : null,
    ganas: Math.min(3, Math.max(1, it.ganas || 1)),
    link: it.link || null,
    imagen: it.imagen || null,
    emoji: it.emoji || "🎁",
    notas: it.notas || "",
    loTengo: !!it.loTengo,
  }));

  const tints = ["var(--butter)", "var(--mint)", "var(--pink)", "#c9d3ff", "#ffc9a8"];
  const $ = (s) => document.querySelector(s);
  const money = (n) =>
    n == null ? "—" : "$" + n.toLocaleString("es-MX", { maximumFractionDigits: 0 });
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hearts = (n) =>
    `<span class="hearts" title="${["", "estaría padre", "lo quiero mucho", "¡lo quiero muchísimo!"][n]}">` +
    "♥".repeat(n) + `<span class="off">${"♥".repeat(3 - n)}</span></span>`;
  const ganasTxt = ["", "Estaría padre", "Lo quiero mucho", "Lo quiero muchísimo"];

  // --- state
  const state = { cat: "Todo", q: "", sort: "ganas", hideGot: false, budget: Infinity };
  const cats = ["Todo", ...new Set(items.map((i) => i.categoria))];
  const maxPrice = Math.max(0, ...items.map((i) => i.precio || 0));

  // --- stats
  const pending = items.filter((i) => !i.loTengo).length;
  $("#stats").innerHTML =
    `<span>${items.length} deseos</span>` +
    `<span>${pending} pendientes</span>` +
    `<span>${items.length - pending} cumplidos ✓</span>`;

  // --- chips
  $("#chips").innerHTML = cats
    .map((c) => `<button class="chip${c === "Todo" ? " on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`)
    .join("");
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    state.cat = b.dataset.cat;
    document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b));
    render();
  });

  $("#q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $("#hideGot").addEventListener("change", (e) => { state.hideGot = e.target.checked; render(); });

  // budget slider: 0–100 maps to 0–maxPrice, 100 = sin límite
  const budgetEl = $("#budget");
  if (maxPrice === 0) budgetEl.closest(".budget").hidden = true;
  budgetEl.addEventListener("input", () => {
    const v = +budgetEl.value;
    if (v >= 100) { state.budget = Infinity; $("#budgetOut").textContent = "sin límite"; }
    else {
      const step = maxPrice > 2000 ? 100 : 50;
      state.budget = Math.max(step, Math.round((v / 100) * maxPrice / step) * step);
      $("#budgetOut").textContent = "hasta " + money(state.budget);
    }
    render();
  });

  function visible() {
    let list = items.filter((i) => {
      if (state.cat !== "Todo" && i.categoria !== state.cat) return false;
      if (state.hideGot && i.loTengo) return false;
      if (state.budget !== Infinity && (i.precio == null || i.precio > state.budget)) return false;
      if (state.q && !(i.nombre + " " + i.categoria + " " + i.notas).toLowerCase().includes(state.q)) return false;
      return true;
    });
    const p = (x) => (x.precio == null ? Infinity : x.precio);
    const sorters = {
      ganas: (a, b) => a.loTengo - b.loTengo || b.ganas - a.ganas || p(a) - p(b),
      barato: (a, b) => a.loTengo - b.loTengo || p(a) - p(b),
      caro: (a, b) => a.loTengo - b.loTengo || (b.precio ?? -1) - (a.precio ?? -1),
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
    };
    return list.sort(sorters[state.sort]);
  }

  function render() {
    const list = visible();
    $("#empty").hidden = list.length > 0;
    $("#board").innerHTML = list
      .map((it, idx) => {
        const rot = ((it.id * 37) % 7) - 3; // estable por item
        const art = it.imagen
          ? `<img src="${esc(it.imagen)}" alt="" loading="lazy" />`
          : `<span>${esc(it.emoji)}</span>`;
        return `
        <button class="tag${it.loTengo ? " got" : ""}" data-id="${it.id}"
          style="--rot:${rot}deg; --tint:${tints[it.id % tints.length]}; --i:${idx}">
          <span class="hole"></span>
          ${it.loTengo ? `<span class="stamp">¡ya lo tengo!</span>` : ""}
          ${!it.loTengo && it.ganas === 3 ? `<span class="top">★ top</span>` : ""}
          <div class="art">${art}</div>
          <div class="info">
            <div class="cat">${esc(it.categoria)}</div>
            <div class="name">${esc(it.nombre)}</div>
            <div class="meta"><span class="price">${money(it.precio)}</span>${hearts(it.ganas)}</div>
          </div>
        </button>`;
      })
      .join("");
  }

  // --- modal
  const modal = $("#modal");
  function open(id) {
    const it = items.find((x) => x.id === +id);
    if (!it) return;
    const art = it.imagen ? `<img src="${esc(it.imagen)}" alt="" />` : esc(it.emoji);
    $("#modalBody").innerHTML = `
      <div class="m-art" style="background:${tints[it.id % tints.length]}">${art}</div>
      <div class="m-body">
        <div class="cat">${esc(it.categoria)}</div>
        <h2>${esc(it.nombre)}</h2>
        <div class="m-row">
          <span><strong>Precio aprox:</strong> ${money(it.precio)}</span>
          <span>${hearts(it.ganas)} ${ganasTxt[it.ganas]}</span>
        </div>
        ${it.notas ? `<p class="m-notes">${esc(it.notas)}</p>` : ""}
        ${it.loTengo ? `<p class="got-msg">Este ya me lo regalaron 💛 ¡gracias!</p>` : ""}
        <div class="m-actions">
          ${it.link && !it.loTengo ? `<a class="btn" href="${esc(it.link)}" target="_blank" rel="noopener">ver dónde comprarlo ↗</a>` : ""}
          <button class="btn ghost" data-copy="${it.id}">copiar link a este</button>
        </div>
      </div>`;
    modal.showModal();
    history.replaceState(null, "", "#item-" + it.id);
  }
  function close() {
    modal.close();
  }
  modal.addEventListener("close", () => history.replaceState(null, "", location.pathname + location.search));
  $("#board").addEventListener("click", (e) => {
    const t = e.target.closest(".tag");
    if (t) open(t.dataset.id);
  });
  $("#close").addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
    const c = e.target.closest("[data-copy]");
    if (c) copy(location.origin + location.pathname + "#item-" + c.dataset.copy, "Link del regalo copiado ✦");
  });

  // --- share
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch { prompt("Copia este link:", text); }
  }
  $("#share").addEventListener("click", async () => {
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try { await navigator.share({ title: "La wishlist de Nani", url }); return; } catch {}
    }
    copy(url, "Link copiado ✦");
  });

  // --- surprise pick
  function confetti() {
    const colors = ["#e2462c", "#2b45d4", "#ffd863", "#b9e3c6", "#f6b3c8"];
    for (let i = 0; i < 60; i++) {
      const c = document.createElement("div");
      c.className = "confetti";
      c.style.left = Math.random() * 100 + "vw";
      c.style.background = colors[i % colors.length];
      c.style.borderRadius = Math.random() > 0.5 ? "50%" : "2px";
      c.style.animationDuration = 1.6 + Math.random() * 1.6 + "s";
      c.style.animationDelay = Math.random() * 0.3 + "s";
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 3800);
    }
  }
  $("#surpriseBtn").addEventListener("click", () => {
    const pool = visible().filter((i) => !i.loTengo);
    if (!pool.length) return toast("No hay nada pendiente con estos filtros");
    // más ganas = más probabilidad
    const bag = pool.flatMap((i) => Array(i.ganas).fill(i));
    const pick = bag[Math.floor(Math.random() * bag.length)];
    const el = document.querySelector(`.tag[data-id="${pick.id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    confetti();
    setTimeout(() => open(pick.id), 650);
  });

  render();

  // deep link #item-3
  const m = location.hash.match(/^#item-(\d+)$/);
  if (m) setTimeout(() => open(m[1]), 300);
})();
