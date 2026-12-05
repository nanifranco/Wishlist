(() => {
  "use strict";
  const C = window.WL_CONFIG;
  const API = `https://api.github.com/repos/${C.owner}/${C.repo}/contents/`;
  const RAW = `https://raw.githubusercontent.com/${C.owner}/${C.repo}/${C.branch}/`;
  const TOKEN_KEY = "wl-token";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ---------------------------------------------------------------- utilidades
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
  const money = (n) => (n == null ? "Precio variable" : "$" + n.toLocaleString("es-MX"));
  const priceOf = (r) => (typeof r.precio === "number" ? r.precio : null);
  const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const tints = ["#f1e1e1", "#efe4d6", "#e9dde4", "#f3e8dc", "#e6dad6"];
  const tintOf = (id) => tints[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length];
  const ganasTxt = ["", "Estaría lindo", "Me encantaría", "Lo que más quiero"];
  const RANGOS = [
    { label: "Hasta $500", min: 0, max: 500 },
    { label: "$500 – $1,000", min: 500, max: 1000 },
    { label: "$1,000 – $3,000", min: 1000, max: 3000 },
    { label: "$3,000 – $10,000", min: 3000, max: 10000 },
    { label: "Soñar es gratis ✨", min: 10000, max: Infinity, fun: true },
  ];
  const rangoDe = (p) => (p == null ? null : RANGOS.find((r) => p >= r.min && p < r.max));
  const dots = (n) => `<span class="ganas">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const fecha = (iso) => {
    try { return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }); }
    catch { return ""; }
  };
  const GRIP = `<svg viewBox="0 0 12 18" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></g></svg>`;
  const CHECK = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
  const EMOJIS = "🎁 🎧 📷 📚 📖 💄 🌹 💐 👗 👟 👜 💍 ⌚ 🕯️ ☕ 🍷 🍫 🧁 🎮 🎨 ✏️ 🪴 🧸 🎟️ 🎭 🎬 🎵 ✈️ 🗻 🏕️ 🧶 🛠️ 💻 📱 🖼️ 🛋️".split(" ");

  // ---------------------------------------------------------------- GitHub
  const store = {
    get() { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } },
    set(v) { try { localStorage.setItem(TOKEN_KEY, v); } catch {} },
    clear() { try { localStorage.removeItem(TOKEN_KEY); } catch {} },
  };
  let token = store.get();

  const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const toB64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };

  async function gh(method, path, body) {
    const url = API + path + (method === "GET" ? `?ref=${C.branch}&t=${Date.now()}` : "");
    const r = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(json.message || r.statusText); e.status = r.status; throw e; }
    return json;
  }

  // ---------------------------------------------------------------- estado
  let data = { categorias: [], regalos: [] };
  let sha = null;
  let view = "lista";
  let query = "";
  const history = [];

  async function load() {
    const res = await gh("GET", C.path);
    sha = res.sha;
    data = JSON.parse(fromB64(res.content));
    data.categorias = Array.isArray(data.categorias) ? data.categorias : [];
    data.regalos = Array.isArray(data.regalos) ? data.regalos : [];
    data.regalos.forEach((r) => {
      r.id ||= uid();
      r.categoria ||= "Otros";
      if (!data.categorias.includes(r.categoria)) data.categorias.push(r.categoria);
    });
  }

  // Cada cambio pasa por aquí: guarda una copia para poder deshacer.
  function mutate(fn, msg, { undo = true } = {}) {
    const before = JSON.stringify(data);
    fn();
    if (JSON.stringify(data) === before) return;
    history.push(before);
    if (history.length > 50) history.shift();
    render();
    queueSave();
    if (msg) snack(msg, undo);
  }
  function undo() {
    const prev = history.pop();
    if (!prev) return snack("No hay nada que deshacer", false);
    data = JSON.parse(prev);
    render();
    queueSave();
    snack("Listo, se deshizo", false);
  }

  // ---------------------------------------------------------------- guardado automático
  let saveTimer = null, saving = false, dirty = false, lastSaved = null;
  function setStatus(txt, cls = "") {
    const s = $("#status");
    s.textContent = txt;
    s.className = "status " + cls;
  }
  function queueSave() {
    dirty = true;
    setStatus("Guardando…", "saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 800);
  }
  async function save() {
    if (saving) { saveTimer = setTimeout(save, 400); return; }
    if (!dirty) return;
    saving = true; dirty = false;
    setStatus("Guardando…", "saving");
    try {
      const res = await gh("PUT", C.path, {
        message: "Actualizar wishlist",
        content: toB64(JSON.stringify(data, null, 2) + "\n"),
        sha,
        branch: C.branch,
      });
      sha = res.content.sha;
      lastSaved = Date.now();
      if (!dirty) setStatus("Guardado");
    } catch (e) {
      dirty = true;
      if (e.status === 409 || e.status === 422) setStatus("Se editó en otro lado · recarga la página", "err");
      else if (e.status === 401 || e.status === 403) setStatus("La llave expiró · desconecta y vuelve a conectar", "err");
      else { setStatus("Sin conexión · reintentando…", "err"); saveTimer = setTimeout(save, 4000); }
    } finally { saving = false; }
  }
  setInterval(() => {
    if (!dirty && !saving && lastSaved) {
      const m = Math.round((Date.now() - lastSaved) / 60000);
      setStatus(m < 1 ? "Guardado" : `Guardado hace ${m} min`);
    }
  }, 30000);
  window.addEventListener("beforeunload", (e) => { if (dirty || saving || uploading) { e.preventDefault(); e.returnValue = ""; } });

  // ---------------------------------------------------------------- snack (aviso con deshacer)
  let snackTimer;
  function snack(msg, canUndo = true) {
    $("#snackTxt").textContent = msg;
    $("#snackUndo").hidden = !canUndo;
    $("#snack").classList.add("show");
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => $("#snack").classList.remove("show"), canUndo ? 6000 : 2400);
  }
  $("#snackUndo").addEventListener("click", () => { $("#snack").classList.remove("show"); undo(); });

  // ---------------------------------------------------------------- render
  const pend = () => data.regalos.filter((r) => !r.recibido);
  const recs = () => data.regalos.filter((r) => r.recibido);
  const matches = (r) => !query || norm(r.nombre + " " + r.notas + " " + r.categoria).includes(query);

  function thumb(r) {
    const img = safeUrl(r.imagen);
    return `<div class="thumb" style="--tint:${tintOf(r.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" />` : esc(r.emoji || "🎁")}</div>`;
  }
  function rowHTML(r) {
    const p = priceOf(r), rg = rangoDe(p);
    return `
      <div class="row" data-id="${esc(r.id)}" tabindex="0" aria-label="Editar ${esc(r.nombre)}">
        <span class="handle" data-drag="item" title="Arrastra para mover" aria-hidden="true">${GRIP}</span>
        ${thumb(r)}
        <div>
          <div class="r-name">${esc(r.nombre)}</div>
          <div class="r-meta">
            ${r.cantidad > 1 ? `<span class="qty">× ${r.cantidad}</span>` : ""}
            <span>${money(p)}${rg?.fun ? " · " + rg.label : ""}</span>
            ${r.ganas === 3 ? `<span class="fav">★ Favorito</span>` : `<span>${ganasTxt[r.ganas || 1]}</span>`}
            ${!safeUrl(r.link) ? `<span class="warn">sin link</span>` : ""}
          </div>
        </div>
        <div class="r-actions">
          <button class="got-btn" data-act="got" title="Marcar como recibido">${CHECK}<span>Ya lo recibí</span></button>
          <button class="icon-btn" data-menu="item" aria-label="Más opciones">⋯</button>
        </div>
      </div>`;
  }
  function recRowHTML(r) {
    return `
      <div class="row" data-id="${esc(r.id)}" tabindex="0" aria-label="Editar ${esc(r.nombre)}" style="grid-template-columns: 52px 1fr auto; padding-left: 10px">
        ${thumb(r)}
        <div>
          <div class="r-name">${esc(r.nombre)}</div>
          <div class="r-meta">
            <span>${esc(r.categoria)}</span>
            ${r.fechaRecibido ? `<span>Recibido el ${fecha(r.fechaRecibido)}</span>` : ""}
          </div>
        </div>
        <div class="r-actions">
          <button class="got-btn" data-act="unget" title="Regresar a la lista pública">↺ <span>Regresar a la lista</span></button>
          <button class="icon-btn" data-menu="rec" aria-label="Más opciones">⋯</button>
        </div>
      </div>`;
  }

  function render() {
    const P = pend(), R = recs();
    $("#nPend").textContent = P.length;
    $("#nRec").textContent = R.length;
    $("#exBanner").hidden = !data.regalos.some((r) => /^ejemplo:/i.test(r.nombre));

    // --- secciones por categoría
    let anyMatch = false;
    $("#sections").innerHTML = data.categorias.map((c) => {
      const all = P.filter((r) => r.categoria === c);
      const list = all.filter(matches);
      if (query && !list.length) return "";
      if (list.length) anyMatch = true;
      return `
        <section class="cat-sec" data-cat="${esc(c)}">
          <div class="cat-head">
            <span class="handle" data-drag="cat" title="Arrastra para reordenar categorías" aria-hidden="true">${GRIP}</span>
            <button class="cat-name" data-act="rename" title="Toca para cambiar el nombre">${esc(c)}</button>
            <span class="cat-count">${all.length}</span>
            <span class="spacer"></span>
            <button class="add-here" data-act="add-here">+ Agregar aquí</button>
            <button class="icon-btn" data-menu="cat" aria-label="Opciones de ${esc(c)}">⋯</button>
          </div>
          <div class="items">${list.map(rowHTML).join("")}</div>
          ${all.length ? "" : `<div class="empty-cat">Aún no hay regalos en ${esc(c)}. <button data-act="add-here">Agregar uno</button></div>`}
        </section>`;
    }).join("");

    // --- estados vacíos / sin resultados
    const nr = $("#noResults");
    if (query && !anyMatch) {
      nr.hidden = false;
      nr.innerHTML = `<p>No encontré “${esc($("#search").value)}”.</p>
        <button class="btn sm" data-act="create-from-search">+ Crear “${esc($("#search").value)}”</button>`;
    } else if (!data.categorias.length) {
      nr.hidden = false;
      nr.innerHTML = `<div class="empty-big"><div class="ico">🎁</div><p>Tu lista está vacía</p>
        <small>Empieza creando una categoría (ej. Ropa, Libros) o agrega tu primer regalo directo.</small>
        <button class="btn sm" data-act="first-item">+ Agregar mi primer regalo</button></div>`;
    } else nr.hidden = true;
    $("#newCatBox").hidden = !!query;

    // --- recibidos
    const RL = R.filter(matches).sort((a, b) => (b.fechaRecibido || "").localeCompare(a.fechaRecibido || ""));
    $("#recList").innerHTML = RL.length
      ? RL.map(recRowHTML).join("")
      : `<div class="empty-big"><div class="ico">💝</div><p>${query ? "Nada con esa búsqueda" : "Todavía nada por aquí"}</p>
         <small>Cuando te regalen algo, toca <b>Ya lo recibí</b> en tu lista y se moverá aquí.</small></div>`;
  }

  // ---------------------------------------------------------------- vistas
  function setView(v) {
    view = v;
    $$(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === v));
    $("#view-lista").hidden = v !== "lista";
    $("#view-recibidos").hidden = v !== "recibidos";
    $("#addCatTop").hidden = v !== "lista";
  }
  $$(".tabs button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.tab)));

  $("#search").addEventListener("input", (e) => { query = norm(e.target.value.trim()); render(); });

  function flash(id) {
    requestAnimationFrame(() => {
      const el = $(`.row[data-id="${CSS.escape(id)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      el.classList.add("flash");
      setTimeout(() => el.classList.remove("flash"), 1300);
    });
  }

  // ---------------------------------------------------------------- acciones sobre regalos
  const byId = (id) => data.regalos.find((r) => r.id === id);
  const catCount = (c) => data.regalos.filter((r) => r.categoria === c).length;

  function markGot(r) {
    mutate(() => { r.recibido = true; r.fechaRecibido = new Date().toISOString(); }, `“${r.nombre}” pasó a Ya recibí`);
  }
  function unGot(r) {
    mutate(() => { r.recibido = false; delete r.fechaRecibido; }, `“${r.nombre}” regresó a tu lista`);
  }
  function removeItem(r) {
    mutate(() => { data.regalos = data.regalos.filter((x) => x !== r); }, `Eliminaste “${r.nombre}”`);
  }
  function duplicate(r) {
    const copy = { ...JSON.parse(JSON.stringify(r)), id: uid(), nombre: r.nombre + " (copia)" };
    mutate(() => data.regalos.splice(data.regalos.indexOf(r) + 1, 0, copy), "Duplicado");
    flash(copy.id);
  }
  function moveItem(r, dir) {
    const same = data.regalos.filter((x) => x.categoria === r.categoria && !x.recibido);
    const i = same.indexOf(r), other = same[i + dir];
    if (!other) return;
    mutate(() => {
      const a = data.regalos.indexOf(r), b = data.regalos.indexOf(other);
      [data.regalos[a], data.regalos[b]] = [data.regalos[b], data.regalos[a]];
    }, dir < 0 ? "Movido arriba" : "Movido abajo");
    flash(r.id);
  }
  function moveToCat(r, cat) {
    mutate(() => {
      data.regalos.splice(data.regalos.indexOf(r), 1);
      r.categoria = cat;
      const last = data.regalos.map((x) => x.categoria).lastIndexOf(cat);
      data.regalos.splice(last + 1, 0, r);
    }, `Movido a ${cat}`);
    flash(r.id);
  }

  // ---------------------------------------------------------------- categorías
  function addCategory(name) {
    name = name.trim();
    if (!name) return false;
    const exist = data.categorias.find((c) => norm(c) === norm(name));
    if (exist) { snack(`Ya tienes “${exist}”`, false); return false; }
    mutate(() => data.categorias.push(name), `Categoría “${name}” creada`);
    requestAnimationFrame(() => $(`.cat-sec[data-cat="${CSS.escape(name)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    return true;
  }
  function renameCategory(old, name) {
    name = name.trim();
    if (!name || name === old) return;
    if (data.categorias.some((c) => c !== old && norm(c) === norm(name))) return snack("Ya existe una categoría con ese nombre", false);
    mutate(() => {
      data.categorias[data.categorias.indexOf(old)] = name;
      data.regalos.forEach((r) => { if (r.categoria === old) r.categoria = name; });
    }, `Renombrada a “${name}”`);
  }
  function deleteCategory(c, moveTo) {
    const n = catCount(c);
    mutate(() => {
      data.categorias = data.categorias.filter((x) => x !== c);
      if (moveTo) data.regalos.forEach((r) => { if (r.categoria === c) r.categoria = moveTo; });
      else data.regalos = data.regalos.filter((r) => r.categoria !== c);
    }, moveTo ? `“${c}” eliminada · sus regalos pasaron a ${moveTo}` : n ? `“${c}” y sus ${n} regalos eliminados` : `“${c}” eliminada`);
  }
  function moveCategory(c, dir) {
    const i = data.categorias.indexOf(c), j = i + dir;
    if (j < 0 || j >= data.categorias.length) return;
    mutate(() => { [data.categorias[i], data.categorias[j]] = [data.categorias[j], data.categorias[i]]; }, "Orden actualizado");
  }
  function startRename(btn) {
    const old = btn.closest(".cat-sec").dataset.cat;
    const input = document.createElement("input");
    input.className = "cat-name-input";
    input.value = old;
    input.maxLength = 40;
    btn.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (ok) => { if (done) return; done = true; if (ok) renameCategory(old, input.value); render(); };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener("blur", () => finish(true));
  }

  // nueva categoría (caja al final de la lista)
  function openNewCat() {
    setView("lista");
    $("#newCatBtn").hidden = true;
    $("#newCatForm").hidden = false;
    $("#newCatInput").value = "";
    $("#newCatBox").scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => $("#newCatInput").focus(), 200);
  }
  function closeNewCat() { $("#newCatBtn").hidden = false; $("#newCatForm").hidden = true; }
  $("#newCatBtn").addEventListener("click", openNewCat);
  $("#addCatTop").addEventListener("click", openNewCat);
  $("#newCatCancel").addEventListener("click", closeNewCat);
  $("#newCatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (addCategory($("#newCatInput").value)) { closeNewCat(); }
  });
  $("#newCatInput").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeNewCat(); } });

  $("#clearExamples").addEventListener("click", () => {
    mutate(() => {
      const exCats = new Set(data.regalos.filter((r) => /^ejemplo:/i.test(r.nombre)).map((r) => r.categoria));
      data.regalos = data.regalos.filter((r) => !/^ejemplo:/i.test(r.nombre));
      data.categorias = data.categorias.filter((c) => !exCats.has(c) || catCount(c) > 0);
    }, "Ejemplos borrados");
  });

  // ---------------------------------------------------------------- menú contextual
  const menu = $("#menu");
  let menuAnchor = null;
  function showMenu(anchor, entries) {
    menuAnchor = anchor;
    menu.innerHTML = entries.map((e, i) =>
      e === "hr" ? "<hr>" :
      e.header ? `<div class="mlabel">${esc(e.header)}</div>` :
      `<button role="menuitem" data-i="${i}" class="${e.danger ? "danger" : ""}" ${e.disabled ? "disabled" : ""}>${esc(e.label)}</button>`
    ).join("");
    menu.hidden = false;
    const r = anchor.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    let left = Math.min(r.right - mw, innerWidth - mw - 8), top = r.bottom + 4;
    if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 4);
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top = top + "px";
    menu.onclick = (ev) => {
      const b = ev.target.closest("button[data-i]");
      if (!b) return;
      hideMenu();
      entries[+b.dataset.i].run();
    };
    menu.querySelector("button:not([disabled])")?.focus();
  }
  function hideMenu() { menu.hidden = true; menuAnchor?.focus?.(); menuAnchor = null; }
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== menuAnchor) hideMenu(); });
  window.addEventListener("scroll", () => { if (!menu.hidden) hideMenu(); }, { passive: true });

  function itemMenu(btn, r) {
    const same = data.regalos.filter((x) => x.categoria === r.categoria && !x.recibido);
    const i = same.indexOf(r);
    const others = data.categorias.filter((c) => c !== r.categoria);
    showMenu(btn, [
      { label: "Editar", run: () => openSheet(r) },
      { label: "Duplicar", run: () => duplicate(r) },
      { label: "Subir", disabled: i <= 0, run: () => moveItem(r, -1) },
      { label: "Bajar", disabled: i >= same.length - 1, run: () => moveItem(r, 1) },
      ...(others.length ? [{ header: "Mover a" }, ...others.map((c) => ({ label: c, run: () => moveToCat(r, c) }))] : []),
      "hr",
      { label: "Eliminar", danger: true, run: () => removeItem(r) },
    ]);
  }
  function recMenu(btn, r) {
    showMenu(btn, [
      { label: "Editar", run: () => openSheet(r) },
      { label: "Regresar a la lista", run: () => unGot(r) },
      "hr",
      { label: "Eliminar", danger: true, run: () => removeItem(r) },
    ]);
  }
  function catMenu(btn, c) {
    const i = data.categorias.indexOf(c), n = catCount(c);
    const others = data.categorias.filter((x) => x !== c);
    const del = n
      ? [{ header: `Eliminar y mover sus ${n} regalos a` }, ...(others.length ? others : ["Otros"]).map((o) => ({ label: o, run: () => { if (!data.categorias.includes(o)) data.categorias.push(o); deleteCategory(c, o); } })),
         "hr", { label: `Eliminar con sus ${n} regalos`, danger: true, run: () => deleteCategory(c, null) }]
      : [{ label: "Eliminar categoría", danger: true, run: () => deleteCategory(c, null) }];
    showMenu(btn, [
      { label: "Agregar regalo aquí", run: () => openSheet(null, { categoria: c }) },
      { label: "Cambiar nombre", run: () => startRename($(`.cat-sec[data-cat="${CSS.escape(c)}"] .cat-name`)) },
      { label: "Subir categoría", disabled: i === 0, run: () => moveCategory(c, -1) },
      { label: "Bajar categoría", disabled: i === data.categorias.length - 1, run: () => moveCategory(c, 1) },
      "hr",
      ...del,
    ]);
  }

  // ---------------------------------------------------------------- clics en la lista
  function onListClick(e) {
    if (e.target.closest(".handle")) return;
    const sec = e.target.closest(".cat-sec");
    const rowEl = e.target.closest(".row");
    const r = rowEl && byId(rowEl.dataset.id);
    const act = e.target.closest("[data-act]")?.dataset.act;
    const menuBtn = e.target.closest("[data-menu]");

    if (menuBtn) {
      const t = menuBtn.dataset.menu;
      if (t === "item") itemMenu(menuBtn, r);
      if (t === "rec") recMenu(menuBtn, r);
      if (t === "cat") catMenu(menuBtn, sec.dataset.cat);
      return;
    }
    if (act === "got") return markGot(r);
    if (act === "unget") return unGot(r);
    if (act === "rename") return startRename(e.target.closest(".cat-name"));
    if (act === "add-here") return openSheet(null, { categoria: sec.dataset.cat });
    if (act === "create-from-search") return openSheet(null, { nombre: $("#search").value.trim() });
    if (act === "first-item") return openSheet(null);
    if (r) openSheet(r);
  }
  $("#view-lista").addEventListener("click", onListClick);
  $("#view-recibidos").addEventListener("click", onListClick);
  document.addEventListener("keydown", (e) => {
    const row = e.target.closest?.(".row");
    if (row && (e.key === "Enter" || e.key === " ") && e.target === row) { e.preventDefault(); openSheet(byId(row.dataset.id)); }
  });

  // ---------------------------------------------------------------- arrastrar y soltar
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const h = e.target.closest(".handle[data-drag]");
    if (!h || e.button > 0 || query) return;
    const type = h.dataset.drag;
    const el = type === "item" ? h.closest(".row") : h.closest(".cat-sec");
    const rect = el.getBoundingClientRect();
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    drag = { type, el, h, id: type === "item" ? el.dataset.id : el.dataset.cat, dy: e.clientY - rect.top, startY: e.clientY, moved: false, ghost: null, marker: null };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.abs(e.clientY - drag.startY) < 4) return;
      drag.moved = true;
      const rect = drag.el.getBoundingClientRect();
      const g = drag.type === "item" ? drag.el.cloneNode(true) : drag.el.querySelector(".cat-head").cloneNode(true);
      g.classList.add("drag-ghost");
      g.style.width = rect.width + "px";
      g.style.left = rect.left + "px";
      if (drag.type === "cat") { g.style.background = "var(--cream)"; g.style.padding = "8px 12px"; }
      document.body.appendChild(g);
      drag.ghost = g;
      drag.el.classList.add("dragging");
      drag.marker = document.createElement("div");
      drag.marker.className = drag.type === "item" ? "drop-marker" : "cat-drop-marker";
    }
    drag.ghost.style.top = e.clientY - drag.dy + "px";
    const y = e.clientY;
    // auto-scroll cerca de los bordes
    if (y < 80) scrollBy(0, -12); else if (y > innerHeight - 80) scrollBy(0, 12);

    if (drag.type === "item") {
      const secs = $$("#sections .cat-sec");
      let sec = secs.find((s) => { const r = s.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
      if (!sec) sec = y < secs[0].getBoundingClientRect().top ? secs[0] : secs[secs.length - 1];
      const box = $(".items", sec);
      const rows = $$(".row", box).filter((x) => x !== drag.el);
      const before = rows.find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
      before ? box.insertBefore(drag.marker, before) : box.appendChild(drag.marker);
    } else {
      const secs = $$("#sections .cat-sec").filter((s) => s !== drag.el);
      const before = secs.find((s) => { const r = s.getBoundingClientRect(); return y < r.top + Math.min(r.height / 2, 60); });
      before ? $("#sections").insertBefore(drag.marker, before) : $("#sections").appendChild(drag.marker);
    }
  });
  function endDrag(apply) {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) return;
    d.ghost.remove();
    d.el.classList.remove("dragging");
    const m = d.marker;
    if (apply && m.parentNode) {
      if (d.type === "item") {
        const r = byId(d.id);
        const targetCat = m.closest(".cat-sec").dataset.cat;
        const beforeId = m.nextElementSibling?.classList.contains("row") ? m.nextElementSibling.dataset.id : null;
        m.remove();
        mutate(() => {
          data.regalos.splice(data.regalos.indexOf(r), 1);
          r.categoria = targetCat;
          let at;
          if (beforeId) at = data.regalos.indexOf(byId(beforeId));
          else { const last = data.regalos.map((x) => x.categoria).lastIndexOf(targetCat); at = last < 0 ? data.regalos.length : last + 1; }
          data.regalos.splice(at, 0, r);
        }, targetCat !== d.el.closest(".cat-sec").dataset.cat ? `Movido a ${targetCat}` : "Orden actualizado");
        flash(d.id);
      } else {
        const beforeCat = m.nextElementSibling?.dataset?.cat ?? null;
        m.remove();
        mutate(() => {
          data.categorias = data.categorias.filter((c) => c !== d.id);
          const at = beforeCat == null ? data.categorias.length : data.categorias.indexOf(beforeCat);
          data.categorias.splice(at, 0, d.id);
        }, "Orden de categorías actualizado");
      }
    } else { m.remove(); render(); }
  }
  document.addEventListener("pointerup", () => endDrag(true));
  document.addEventListener("pointercancel", () => endDrag(false));

  // ---------------------------------------------------------------- hoja de edición
  const sheet = $("#sheet"), form = $("#itemForm");
  let editing = null, selCat = null, formSnapshot = "", uploading = false, imgMode = "subir";

  $("#emojiGrid").innerHTML = EMOJIS.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join("");

  function formValues() {
    const precio = form.precio.value === "" ? null : Math.max(0, Math.round(+form.precio.value));
    return {
      nombre: form.nombre.value.trim(),
      categoria: selCat,
      precio,
      ganas: +form.querySelector("input[name=ganas]:checked").value,
      link: form.link.value.trim(),
      imagen: form.imagen.value.trim(),
      emoji: form.emoji.value.trim() || "🎁",
      notas: form.notas.value.trim(),
      cantidad: Math.min(99, Math.max(1, Math.round(+form.cantidad.value || 1))),
      tiendas: $$("#extraLinks input").map((i) => i.value.trim()).filter(Boolean),
      recibido: form.recibido.checked,
    };
  }

  function renderCatPills() {
    $("#catPills").innerHTML =
      data.categorias.map((c) => `<button type="button" role="radio" aria-checked="${c === selCat}" data-cat="${esc(c)}">${esc(c)}</button>`).join("") +
      `<button type="button" class="new" data-newcat>+ Nueva</button>`;
  }
  $("#catPills").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-newcat")) {
      $("#inlineNewCat").hidden = false;
      $("#inlineNewCatInput").value = "";
      $("#inlineNewCatInput").focus();
      return;
    }
    selCat = b.dataset.cat;
    renderCatPills();
    updatePreview();
  });
  function addInlineCat() {
    const v = $("#inlineNewCatInput").value.trim();
    if (!v) return $("#inlineNewCatInput").focus();
    const exist = data.categorias.find((c) => norm(c) === norm(v));
    if (!exist) data.categorias.push(v); // se guarda junto con el regalo
    selCat = exist || v;
    $("#inlineNewCat").hidden = true;
    renderCatPills();
    updatePreview();
  }
  $("#inlineNewCatOk").addEventListener("click", addInlineCat);
  $("#inlineNewCatInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addInlineCat(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $("#inlineNewCat").hidden = true; }
  });

  function setImgMode(m) {
    imgMode = m;
    $$(".img-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.img === m));
    $$(".img-pane").forEach((p) => (p.hidden = p.dataset.pane !== m));
  }
  $$(".img-tabs button").forEach((b) => b.addEventListener("click", () => setImgMode(b.dataset.img)));
  $("#emojiGrid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-emoji]");
    if (!b) return;
    form.emoji.value = b.dataset.emoji;
    form.imagen.value = "";
    updatePreview();
  });
  $("#clearImg").addEventListener("click", () => { form.imagen.value = ""; updatePreview(); });

  function updatePreview() {
    const v = formValues();
    const img = safeUrl(v.imagen);
    const rg = rangoDe(v.precio);
    $("#previewCard").innerHTML = `
      <div class="card${v.recibido ? " got" : ""}" style="--tint:${tintOf(editing?.id || "nuevo")}">
        ${v.ganas === 3 ? `<span class="badge">Favorito</span>` : ""}
        <div class="art">${img ? `<img src="${esc(img)}" alt="" />` : `<span>${esc(v.emoji)}</span>`}</div>
        <div class="info">
          <div class="cat">${esc(v.categoria || "Sin categoría")}</div>
          <div class="name">${esc(v.nombre || "Nombre del regalo")}</div>
          ${rg?.fun ? `<span class="price-tag">${esc(rg.label)}</span>` : ""}
          <div class="meta"><span class="price">${money(v.precio)}</span>${dots(v.ganas)}</div>
        </div>
      </div>`;
    $("#rangoHelp").innerHTML = rg ? `Aparece en el filtro <b>${esc(rg.label)}</b>` : "Sin precio, solo aparece en “Todos”";
    $("#clearImg").hidden = !img;
    $$("#emojiGrid button").forEach((b) => b.classList.toggle("on", !img && b.dataset.emoji === v.emoji));
  }
  form.addEventListener("input", (e) => {
    if (e.target.name === "nombre") { $("#nombreErr").hidden = true; form.nombre.classList.remove("invalid"); }
    updatePreview();
  });

  function openSheet(r, preset = {}) {
    hideMenu();
    editing = r || null;
    form.reset();
    $("#sheetTitle").textContent = r ? "Editar regalo" : "Nuevo regalo";
    $("#deleteInSheet").hidden = !r;
    $("#nombreErr").hidden = true;
    form.nombre.classList.remove("invalid");
    $("#inlineNewCat").hidden = true;
    $("#dropTxt").textContent = "Toca para elegir una foto, o arrástrala aquí";
    lastAuto = {};
    setLinkHelp("Pega el link y traigo el nombre, la foto y la descripción. Puedes cambiar todo después.");
    selCat = r ? r.categoria : preset.categoria || data.categorias[0] || null;
    if (r) {
      form.nombre.value = r.nombre || "";
      form.precio.value = priceOf(r) ?? "";
      form.querySelector(`input[name=ganas][value="${r.ganas || 1}"]`).checked = true;
      form.link.value = r.link || "";
      form.imagen.value = r.imagen || "";
      form.emoji.value = r.emoji || "";
      form.notas.value = r.notas || "";
      form.cantidad.value = r.cantidad || 1;
      renderExtraLinks(r.tiendas || []);
      form.recibido.checked = !!r.recibido;
      setImgMode(safeUrl(r.imagen) ? "url" : "emoji");
    } else {
      form.nombre.value = preset.nombre || "";
      form.cantidad.value = 1;
      renderExtraLinks([]);
      form.recibido.checked = view === "recibidos";
      setImgMode("subir");
    }
    renderCatPills();
    if (!data.categorias.length) { $("#inlineNewCat").hidden = false; }
    updatePreview();
    formSnapshot = JSON.stringify(formValues());
    sheet.showModal();
    setTimeout(() => (r ? form.nombre.blur() : (preset.nombre ? form.nombre : form.link).focus()), 60);
  }
  function closeSheet(force) {
    if (!force && JSON.stringify(formValues()) !== formSnapshot && !confirm("¿Salir sin guardar los cambios?")) return;
    // categorías nuevas que se crearon en la hoja pero no se usaron: quitarlas
    data.categorias = data.categorias.filter((c) => data.regalos.some((r) => r.categoria === c) || $(`.cat-sec[data-cat="${CSS.escape(c)}"]`));
    sheet.close();
  }
  sheet.addEventListener("cancel", (e) => { e.preventDefault(); if (!menu.hidden) return hideMenu(); closeSheet(); });
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || e.target.closest("[data-close]")) closeSheet();
  });
  $("#deleteInSheet").addEventListener("click", () => { const r = editing; sheet.close(); removeItem(r); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (uploading) return snack("Espera a que termine de subir la foto", false);
    const v = formValues();
    if (!v.nombre) {
      $("#nombreErr").hidden = false;
      form.nombre.classList.add("invalid");
      form.nombre.focus();
      return;
    }
    if (v.link && !safeUrl(v.link)) {
      setLinkHelp("El link debe empezar con https://", "bad");
      form.link.focus();
      return;
    }
    v.tiendas = v.tiendas.filter(safeUrl);
    if (!v.tiendas.length) delete v.tiendas;
    if (v.cantidad === 1) delete v.cantidad;
    if (!v.categoria) {
      if (!data.categorias.includes("Otros")) data.categorias.push("Otros");
      v.categoria = "Otros";
    }
    const wasGot = editing?.recibido;
    let id;
    mutate(() => {
      if (!data.categorias.includes(v.categoria)) data.categorias.push(v.categoria);
      if (editing) {
        if (v.recibido && !wasGot) v.fechaRecibido = new Date().toISOString();
        if (!v.recibido) delete editing.fechaRecibido;
        delete editing.tiendas;
        delete editing.cantidad;
        Object.assign(editing, v);
        id = editing.id;
      } else {
        const item = { id: uid(), ...v, ...(v.recibido ? { fechaRecibido: new Date().toISOString() } : {}) };
        const last = data.regalos.map((x) => x.categoria).lastIndexOf(v.categoria);
        data.regalos.splice(last < 0 ? data.regalos.length : last + 1, 0, item);
        id = item.id;
      }
    }, editing ? "Cambios guardados" : `“${v.nombre}” agregado`);
    sheet.close();
    if (v.recibido && view === "lista") setView("lista");
    flash(id);
  });
  form.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit(); }
  });

  // --- cantidad
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]");
    if (!b) return;
    form.cantidad.value = Math.min(99, Math.max(1, (+form.cantidad.value || 1) + +b.dataset.step));
  });

  // --- otras tiendas
  function renderExtraLinks(list) {
    $("#extraLinks").innerHTML = list.map((u) => `
      <div class="extra-link">
        <input type="url" value="${esc(u)}" placeholder="https://…" autocomplete="off" />
        <button type="button" data-rmlink aria-label="Quitar tienda">×</button>
      </div>`).join("");
  }
  $("#addExtraLink").addEventListener("click", () => {
    const cur = $$("#extraLinks input").map((i) => i.value);
    if (cur.length >= 5) return snack("Máximo 5 tiendas extra", false);
    renderExtraLinks([...cur, ""]);
    $$("#extraLinks input").pop().focus();
  });
  $("#extraLinks").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rmlink]");
    if (b) b.closest(".extra-link").remove();
  });

  // --- autollenar desde el link (nombre, foto, descripción y, si se puede, precio)
  let lastAuto = {};
  function setLinkHelp(txt, cls = "") {
    const h = $("#linkHelp");
    h.textContent = txt;
    h.className = "help " + cls;
  }
  function cleanTitle(t, host) {
    t = String(t || "").replace(/\s+/g, " ").trim();
    t = t.replace(/^amazon\.[a-z.]+\s*:\s*/i, "");          // "Amazon.com.mx: …"
    t = t.replace(/\s*:\s*[^:]{2,40}$/, (m) => (/amazon/i.test(host) ? "" : m)); // ": Electrónicos"
    t = t.replace(/\s*[|–—-]\s*(mercado libre|liverpool|amazon|walmart|coppel|sears|palacio de hierro|shein|etsy|ebay)[^|]*$/i, "");
    return t.slice(0, 120);
  }
  function parsePrice(raw) {
    if (raw == null) return null;
    let s = String(raw).replace(/[^\d.,]/g, "");
    if (!s) return null;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");      // 1,299 o 1.299
    else if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); // 1.299,50
    else s = s.replace(/,/g, "");                                            // 1,299.50
    const n = Math.round(parseFloat(s));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  async function microlink(url, withPrice) {
    const q = new URLSearchParams({ url, palette: "false", audio: "false", video: "false" });
    if (withPrice) {
      q.set("data.priceMeta.selector", "meta[property='product:price:amount'], meta[property='og:price:amount'], meta[itemprop='price']");
      q.set("data.priceMeta.attr", "content");
      q.set("data.priceText.selector", ".a-price .a-offscreen, #corePrice_feature_div .a-offscreen, .andes-money-amount__fraction, [itemprop='price'], .a-price-whole");
      q.set("data.priceText.attr", "text");
    }
    const r = await fetch("https://api.microlink.io/?" + q);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.status !== "success") { const e = new Error(j.message || "fail"); e.code = j.code; throw e; }
    return j.data;
  }
  async function autofill(manual) {
    const url = form.link.value.trim();
    if (!safeUrl(url)) {
      if (manual) setLinkHelp("Pega primero un link que empiece con https://", "bad");
      return;
    }
    const btn = $("#autofill");
    btn.classList.add("loading");
    btn.textContent = "Buscando…";
    setLinkHelp("Buscando la información del producto…");
    try {
      let d;
      try { d = await microlink(url, true); } catch { d = await microlink(url, false); }
      const host = (() => { try { return new URL(d.url || url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
      const got = [];
      const title = cleanTitle(d.title, host);
      if (title && (!form.nombre.value.trim() || form.nombre.value === lastAuto.nombre)) {
        form.nombre.value = title; lastAuto.nombre = title; got.push("nombre");
      }
      const img = d.image?.url;
      if (img && (!form.imagen.value.trim() || form.imagen.value === lastAuto.imagen)) {
        form.imagen.value = img; lastAuto.imagen = img; setImgMode("url"); got.push("foto");
      }
      const desc = String(d.description || "").replace(/\s+/g, " ").trim().slice(0, 220);
      if (desc && desc !== title && (!form.notas.value.trim() || form.notas.value === lastAuto.notas)) {
        form.notas.value = desc; lastAuto.notas = desc; got.push("descripción");
      }
      const price = parsePrice(d.priceMeta) ?? parsePrice(d.priceText);
      if (price && (form.precio.value === "" || +form.precio.value === lastAuto.precio)) {
        form.precio.value = price; lastAuto.precio = price; got.push("precio");
      }
      updatePreview();
      if (got.length) {
        setLinkHelp(`✓ ${host}: traje ${got.join(", ")}.${got.includes("precio") ? "" : " El precio ponlo tú."} Revisa que esté bien.`, "ok");
      } else {
        setLinkHelp(`${host} no deja leer su información. Llena los datos a mano (el link sí se guarda).`, "bad");
      }
    } catch (e) {
      setLinkHelp(e.code === "ERATE" || e.code === "EPRO"
        ? "Llegaste al límite de autollenados de hoy. Llénalo a mano o intenta mañana."
        : "No pude leer esa página. Llénalo a mano; el link sí se guarda.", "bad");
    } finally {
      btn.classList.remove("loading");
      btn.textContent = "Autollenar";
    }
  }
  $("#autofill").addEventListener("click", () => autofill(true));
  form.link.addEventListener("paste", () => setTimeout(() => autofill(false), 30));
  form.link.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); autofill(true); } });

  // --- subir foto (se achica y se guarda en el repo)
  async function shrink(file) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new Error("formato");
    const max = 1000, k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * k);
    cv.height = Math.round(img.height * k);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", 0.82);
  }
  async function upload(file) {
    if (!file || !file.type.startsWith("image/")) return snack("Ese archivo no es una imagen", false);
    uploading = true;
    $("#saveBtn").disabled = true;
    $("#dropTxt").textContent = "Subiendo foto…";
    try {
      const dataUrl = await shrink(file);
      const path = `images/${uid()}.jpg`;
      await gh("PUT", path, { message: "Subir foto de regalo", content: dataUrl.split(",")[1], branch: C.branch });
      form.imagen.value = RAW + path;
      $("#dropTxt").textContent = "✓ Foto lista. Toca para cambiarla";
      updatePreview();
      // mostrar la versión local mientras GitHub la publica
      const im = $("#previewCard img");
      if (im) im.src = dataUrl;
    } catch (err) {
      $("#dropTxt").textContent = err.message === "formato"
        ? "No pude leer esa imagen. Prueba con JPG o PNG"
        : "No se pudo subir. Revisa tu conexión e intenta otra vez";
    } finally {
      uploading = false;
      $("#saveBtn").disabled = false;
    }
  }
  $("#fileInput").addEventListener("change", (e) => { upload(e.target.files[0]); e.target.value = ""; });
  const drop = $("#drop");
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); });
  form.addEventListener("paste", (e) => {
    const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
    if (f) { e.preventDefault(); setImgMode("subir"); upload(f); }
  });

  // ---------------------------------------------------------------- botones generales y atajos
  $("#addItemTop").addEventListener("click", () => openSheet(null));
  $("#fab").addEventListener("click", () => openSheet(null));
  $("#copyLink").addEventListener("click", async () => {
    const url = new URL("./", location.href).href;
    try { await navigator.clipboard.writeText(url); snack("Link copiado. ¡Ya lo puedes mandar!", false); }
    catch { prompt("Copia este link:", url); }
  });

  document.addEventListener("keydown", (e) => {
    if ($("#app").hidden) return;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (e.key === "Escape" && !menu.hidden) { hideMenu(); return; }
    if (e.key === "Escape" && drag) { endDrag(false); return; }
    if (sheet.open) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); undo(); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "n" || e.key === "N") { e.preventDefault(); openSheet(null); }
    if (e.key === "/") { e.preventDefault(); $("#search").focus(); }
  });

  // ---------------------------------------------------------------- conectar
  function showSetupErr(m) { const el = $("#setupErr"); el.textContent = m; el.hidden = false; }
  async function start() {
    if (!token) { $("#setup").hidden = false; $("#tokenInput").focus(); return; }
    $("#app").hidden = false;
    setStatus("Cargando…", "saving");
    try {
      await load();
      render();
      setStatus("Guardado");
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        store.clear(); token = "";
        $("#app").hidden = true; $("#setup").hidden = false;
        showSetupErr("Esa llave ya no funciona (quizá expiró). Crea una nueva con los pasos de arriba.");
      } else if (e.status === 404) setStatus("No encuentro items.json o la llave no tiene acceso a Wishlist", "err");
      else setStatus("No se pudo conectar · revisa tu internet y recarga", "err");
    }
  }
  $("#setupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("#tokenInput").value.trim();
    if (!t) return;
    token = t;
    $("#setupBtn").disabled = true;
    $("#setupBtn").textContent = "Conectando…";
    try {
      await gh("GET", C.path);
      store.set(t);
      $("#tokenInput").value = "";
      $("#setup").hidden = true;
      start();
    } catch (err) {
      token = "";
      showSetupErr(err.status === 404
        ? "La llave funciona, pero no tiene acceso al repo Wishlist. Revisa el paso 3."
        : "No pude conectar con esa llave. Revisa que la copiaste completa y que tenga permiso de Contents (paso 4).");
    } finally {
      $("#setupBtn").disabled = false;
      $("#setupBtn").textContent = "Conectar";
    }
  });
  $("#logout").addEventListener("click", () => {
    if (!confirm("¿Desconectar este dispositivo? Para volver a editar aquí tendrás que pegar la llave otra vez.")) return;
    store.clear();
    location.reload();
  });

  start();
})();
