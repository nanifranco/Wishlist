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

  // Rangos de precio (MXN). Cambia nombres o cortes si quieres.
  const RANGOS = [
    { id: "todo", label: "Todos", min: 0, max: Infinity },
    { id: "r1", label: "Un detallito", hint: "hasta $500", min: 0, max: 500 },
    { id: "r2", label: "Con cariño", hint: "$500 – $1,000", min: 500, max: 1000 },
    { id: "r3", label: "Ay, qué lindo", hint: "$1,000 – $3,000", min: 1000, max: 3000 },
    { id: "r4", label: "Te pasaste", hint: "$3,000 – $10,000", min: 3000, max: 10000 },
    { id: "r5", label: "Soñar es gratis ✨", hint: "más de $10,000", min: 10000, max: Infinity },
  ];
  const rangoDe = (it) => RANGOS.find((r) => r.id !== "todo" && it.precio != null && it.precio >= r.min && it.precio < r.max);

  const tints = ["#f1e1e1", "#efe4d6", "#e9dde4", "#f3e8dc", "#e6dad6"];
  const ganasTxt = ["", "Estaría lindo", "Me encantaría", "Lo que más quiero"];
  const $ = (s) => document.querySelector(s);
  const money = (n) =>
    n == null ? "Precio variable" : "$" + n.toLocaleString("es-MX", { maximumFractionDigits: 0 });
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dots = (n) =>
    `<span class="ganas" title="${ganasTxt[n]}">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const inRange = (it, r) =>
    r.id === "todo" || (it.precio != null && it.precio >= r.min && it.precio < r.max);

  const state = { cat: "Todas", rango: "todo", q: "", sort: "ganas", hideGot: false };

  // --- stats
  const pending = items.filter((i) => !i.loTengo).length;
  const catsList = [...new Set(items.map((i) => i.categoria))];
  $("#stats").innerHTML = [
    [pending, "deseos"],
    [catsList.length, catsList.length === 1 ? "categoría" : "categorías"],
    [items.length - pending, "cumplidos"],
  ].map(([n, l]) => `<div class="stat"><b>${n}</b><small>${l}</small></div>`).join("");

  // --- chips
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
    RANGOS.filter((r) => r.id === "todo" || items.some((it) => inRange(it, r)))
      .map((r) => [r.id, r.hint ? `${r.label} · ${r.hint}` : r.label]),
    "rango",
    "todo"
  );

  $("#q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $("#hideGot").addEventListener("change", (e) => { state.hideGot = e.target.checked; render(); });

  function visible() {
    const r = RANGOS.find((x) => x.id === state.rango);
    const list = items.filter((i) => {
      if (state.cat !== "Todas" && i.categoria !== state.cat) return false;
      if (!inRange(i, r)) return false;
      if (state.hideGot && i.loTengo) return false;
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
    $("#count").textContent = list.length === 1 ? "1 deseo" : `${list.length} deseos`;
    $("#board").innerHTML = list
      .map((it, idx) => {
        const art = it.imagen
          ? `<img src="${esc(it.imagen)}" alt="" loading="lazy" />`
          : `<span>${esc(it.emoji)}</span>`;
        const badge = it.loTengo
          ? `<span class="badge">Ya lo tengo</span>`
          : it.ganas === 3 ? `<span class="badge">Favorito</span>` : "";
        return `
        <button class="card${it.loTengo ? " got" : ""}" data-id="${it.id}"
          style="--tint:${tints[it.id % tints.length]}; --i:${idx}">
          ${badge}
          <span class="num">Nº ${String(it.id + 1).padStart(2, "0")}</span>
          <div class="art">${art}</div>
          <div class="info">
            <div class="cat">${esc(it.categoria)}</div>
            <div class="name">${esc(it.nombre)}</div>
            ${rangoDe(it) ? `<span class="price-tag">${esc(rangoDe(it).label)}</span>` : ""}
            <div class="meta"><span class="price">${money(it.precio)}</span>${dots(it.ganas)}</div>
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
          <span>${money(it.precio)}${rangoDe(it) ? ` <em class="muted">· ${esc(rangoDe(it).label)}</em>` : ""}</span>
          <span class="muted">${dots(it.ganas)}&nbsp; ${ganasTxt[it.ganas]}</span>
        </div>
        ${it.notas ? `<p class="m-notes">“${esc(it.notas)}”</p>` : ""}
        ${it.loTengo ? `<p class="got-msg">Este ya me lo regalaron. ¡Gracias!</p>` : ""}
        <div class="m-actions">
          ${it.link && !it.loTengo ? `<a class="btn" href="${esc(it.link)}" target="_blank" rel="noopener">Ver dónde comprarlo</a>` : ""}
          <button class="btn ghost" data-copy="${it.id}">Copiar link</button>
        </div>
      </div>`;
    modal.showModal();
    history.replaceState(null, "", "#item-" + it.id);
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
    if (c) copy(location.origin + location.pathname + "#item-" + c.dataset.copy, "Link copiado");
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
      try { await navigator.share({ title: "Wishlist · Nani", url }); return; } catch {}
    }
    copy(url, "Link copiado");
  });

  // --- sorpréndeme
  function petals() {
    const colors = ["#6b1a2e", "#8c2a42", "#c48a96", "#c9a46a", "#f0c9d0"];
    for (let i = 0; i < 40; i++) {
      const p = document.createElement("div");
      p.className = "petal";
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", (Math.random() * 160 - 80) + "px");
      p.style.animationDuration = 2.4 + Math.random() * 1.8 + "s";
      p.style.animationDelay = Math.random() * 0.4 + "s";
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4800);
    }
  }
  $("#surpriseBtn").addEventListener("click", () => {
    const pool = visible().filter((i) => !i.loTengo);
    if (!pool.length) return toast("No hay nada pendiente con estos filtros");
    const bag = pool.flatMap((i) => Array(i.ganas).fill(i)); // más ganas = más probable
    const pick = bag[Math.floor(Math.random() * bag.length)];
    document.querySelector(`.card[data-id="${pick.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    petals();
    setTimeout(() => open(pick.id), 700);
  });

  render();

  // --- brillitos del encabezado
  const sp = $("#sparkles");
  for (let i = 0; i < 22; i++) {
    const d = document.createElement("i");
    d.style.left = Math.random() * 100 + "%";
    d.style.top = 15 + Math.random() * 75 + "%";
    d.style.setProperty("--t", 3 + Math.random() * 4 + "s");
    d.style.setProperty("--d", Math.random() * 5 + "s");
    sp.appendChild(d);
  }

  // --- intro: telón que se abre (una vez por visita; clic para saltar)
  const intro = $("#intro");
  let seen = false;
  try { seen = sessionStorage.getItem("wl-intro") === "1"; } catch {}
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function openCurtain() {
    if (intro.classList.contains("open")) return;
    intro.classList.add("open");
    document.body.classList.add("ready");
    try { sessionStorage.setItem("wl-intro", "1"); } catch {}
    setTimeout(() => intro.classList.add("gone"), 1400);
  }
  if (seen || reduce) {
    intro.classList.add("gone");
    document.body.classList.add("ready");
  } else {
    intro.addEventListener("click", openCurtain);
    setTimeout(openCurtain, 2300);
  }

  const m = location.hash.match(/^#item-(\d+)$/);
  if (m) setTimeout(() => open(m[1]), 300);
})();
