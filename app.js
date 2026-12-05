(async () => {
  const $ = (s) => document.querySelector(s);

  let data;
  try {
    data = await window.loadWishlist();
  } catch {
    $("#count").textContent = "No se pudo cargar la lista. Intenta de nuevo en un momento.";
    return;
  }

  // Lo que ya recibí NO se muestra aquí: solo en el panel.
  const items = (data.regalos || [])
    .filter((it) => !it.recibido)
    .map((it, i) => ({
      id: it.id || "i" + i,
      idx: i,
      nombre: it.nombre || "Sin nombre",
      categoria: it.categoria || "Otros",
      precio: typeof it.precio === "number" ? it.precio : null,
      ganas: Math.min(3, Math.max(1, it.ganas || 1)),
      link: it.link || null,
      imagen: it.imagen || null,
      emoji: it.emoji || "🎁",
      notas: it.notas || "",
      cantidad: Math.max(1, it.cantidad || 1),
      tiendas: (it.tiendas || []).filter((u) => /^https?:\/\//i.test(u)),
    }));

  const RANGOS = [
    { id: "todo", label: "Todos", min: 0, max: Infinity },
    { id: "r1", label: "Hasta $500", min: 0, max: 500 },
    { id: "r2", label: "$500 – $1,000", min: 500, max: 1000 },
    { id: "r3", label: "$1,000 – $3,000", min: 1000, max: 3000 },
    { id: "r4", label: "$3,000 – $10,000", min: 3000, max: 10000 },
    { id: "r5", label: "Soñar es gratis ✨", min: 10000, max: Infinity, fun: true },
  ];
  const rangoDe = (it) =>
    RANGOS.find((r) => r.id !== "todo" && it.precio != null && it.precio >= r.min && it.precio < r.max);
  const inRange = (it, r) =>
    r.id === "todo" || (it.precio != null && it.precio >= r.min && it.precio < r.max);

  const tints = ["#f1e1e1", "#efe4d6", "#e9dde4", "#f3e8dc", "#e6dad6"];
  const ganasTxt = ["", "Estaría lindo", "Me encantaría", "Lo que más quiero"];
  const money = (n) =>
    n == null ? "Precio variable" : "$" + n.toLocaleString("es-MX", { maximumFractionDigits: 0 });
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const host = (u) => { try { return new URL(u).hostname.replace(/^(www|articulo|listado)\./, ""); } catch { return "la tienda"; } };
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : null);
  const dots = (n) =>
    `<span class="ganas" title="${ganasTxt[n]}">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const tintOf = (it) => tints[it.idx % tints.length];
  const artOf = (it) =>
    safeUrl(it.imagen) ? `<img src="${esc(it.imagen)}" alt="" loading="lazy" />` : `<span>${esc(it.emoji)}</span>`;

  const state = { cat: "Todas", rango: "todo", q: "", sort: "lista" };

  // categorías en el orden del panel, solo las que tienen algo
  const orden = data.categorias || [];
  const catsList = [...new Set(items.map((i) => i.categoria))].sort(
    (a, b) => (orden.indexOf(a) + 1 || 999) - (orden.indexOf(b) + 1 || 999)
  );

  $("#stats").innerHTML = [
    [items.length, items.length === 1 ? "deseo" : "deseos"],
    [catsList.length, catsList.length === 1 ? "categoría" : "categorías"],
  ].map(([n, l]) => `<div class="stat"><b>${n}</b><small>${l}</small></div>`).join("");

  function chipRow(el, values, key, current) {
    el.innerHTML = values
      .map(([v, label]) => `<button class="chip${v === current ? " on" : ""}" data-v="${esc(v)}">${esc(label)}</button>`)
      .join("");
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      state[key] = b.dataset.v;
      el.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b));
      render();
    });
  }
  chipRow($("#chips"), [["Todas", "Todas"], ...catsList.map((c) => [c, c])], "cat", "Todas");
  chipRow(
    $("#prices"),
    RANGOS.filter((r) => r.id === "todo" || items.some((it) => inRange(it, r))).map((r) => [r.id, r.label]),
    "rango",
    "todo"
  );

  $("#q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });

  function visible() {
    const r = RANGOS.find((x) => x.id === state.rango);
    const list = items.filter((i) => {
      if (state.cat !== "Todas" && i.categoria !== state.cat) return false;
      if (!inRange(i, r)) return false;
      if (state.q && !(i.nombre + " " + i.categoria + " " + i.notas).toLowerCase().includes(state.q)) return false;
      return true;
    });
    const p = (x) => (x.precio == null ? Infinity : x.precio);
    const sorters = {
      lista: (a, b) => a.idx - b.idx,
      barato: (a, b) => p(a) - p(b),
      caro: (a, b) => (b.precio ?? -1) - (a.precio ?? -1),
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
    };
    return list.sort(sorters[state.sort]);
  }

  function render() {
    const list = visible();
    $("#empty").hidden = list.length > 0;
    $("#count").textContent = list.length === 1 ? "1 deseo" : `${list.length} deseos`;
    $("#board").innerHTML = list
      .map((it, n) => `
        <button class="card" data-id="${esc(it.id)}" style="--tint:${tintOf(it)}; --i:${n}">
          ${it.ganas === 3 ? `<span class="badge">Favorito</span>` : ""}
          <div class="art">${artOf(it)}</div>
          <div class="info">
            <div class="cat">${esc(it.categoria)}</div>
            <div class="name">${esc(it.nombre)}</div>
            ${rangoDe(it)?.fun ? `<span class="price-tag">${esc(rangoDe(it).label)}</span>` : ""}
            <div class="meta"><span class="price">${money(it.precio)}${it.cantidad > 1 ? ` <small class="qty-pub">× ${it.cantidad}</small>` : ""}</span>${dots(it.ganas)}</div>
          </div>
        </button>`)
      .join("");
  }

  // --- detalle
  const modal = $("#modal");
  function open(id) {
    const it = items.find((x) => x.id === id);
    if (!it) return;
    const link = safeUrl(it.link);
    $("#modalBody").innerHTML = `
      <div class="m-art" style="background:${tintOf(it)}">${artOf(it)}</div>
      <div class="m-body">
        <div class="cat">${esc(it.categoria)}</div>
        <h2>${esc(it.nombre)}</h2>
        <div class="m-row">
          <span>${money(it.precio)}${rangoDe(it)?.fun ? ` <em class="muted">· ${esc(rangoDe(it).label)}</em>` : ""}</span>
          <span class="muted">${dots(it.ganas)}&nbsp; ${ganasTxt[it.ganas]}</span>
        </div>
        ${it.cantidad > 1 ? `<p class="m-qty">Me gustaría tener <b>${it.cantidad}</b></p>` : ""}
        ${it.notas ? `<p class="m-notes">“${esc(it.notas)}”</p>` : ""}
        <div class="m-actions">
          ${link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Ver en ${esc(host(link))}</a>` : ""}
          ${it.tiendas.map((u) => `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>`).join("")}
          <button class="btn ghost" data-copy="${esc(it.id)}">Copiar link</button>
        </div>
      </div>`;
    modal.showModal();
    history.replaceState(null, "", "#" + encodeURIComponent(it.id));
  }
  modal.addEventListener("close", () => history.replaceState(null, "", location.pathname + location.search));
  $("#board").addEventListener("click", (e) => {
    const t = e.target.closest(".card");
    if (t) open(t.dataset.id);
  });
  $("#close").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.close();
    const c = e.target.closest("[data-copy]");
    if (c) copy(location.origin + location.pathname + "#" + encodeURIComponent(c.dataset.copy), "Link copiado");
  });

  // --- compartir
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
      try { await navigator.share({ title: "Wishlist · Nani", url }); return; } catch {}
    }
    copy(url, "Link copiado");
  });

  // --- sorpréndeme
  function petals() {
    const colors = ["#5a0f1d", "#8a1f33", "#b23a52", "#d9b8be"];
    for (let i = 0; i < 40; i++) {
      const p = document.createElement("div");
      p.className = "petal";
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", Math.random() * 160 - 80 + "px");
      p.style.animationDuration = 2.4 + Math.random() * 1.8 + "s";
      p.style.animationDelay = Math.random() * 0.4 + "s";
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4800);
    }
  }
  $("#surpriseBtn").addEventListener("click", () => {
    const pool = visible();
    if (!pool.length) return toast("No hay nada con estos filtros");
    const bag = pool.flatMap((i) => Array(i.ganas).fill(i));
    const pick = bag[Math.floor(Math.random() * bag.length)];
    document.querySelector(`.card[data-id="${CSS.escape(pick.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    petals();
    setTimeout(() => open(pick.id), 700);
  });

  render();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h) setTimeout(() => open(h), 300);
})();
