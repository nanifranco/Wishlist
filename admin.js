(() => {
  const C = window.WL_CONFIG;
  const API = `https://api.github.com/repos/${C.owner}/${C.repo}/contents/${C.path}`;
  const TOKEN_KEY = "wl-token";
  const $ = (s) => document.querySelector(s);

  const tints = ["#f1e1e1", "#efe4d6", "#e9dde4", "#f3e8dc", "#e6dad6"];
  const ganasTxt = ["", "Estaría lindo", "Me encantaría", "Lo que más quiero"];
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
  const money = (n) => (n == null ? "Precio variable" : "$" + n.toLocaleString("es-MX"));
  const dots = (n) => `<span class="ganas" title="${ganasTxt[n]}">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- token (solo en este dispositivo)
  const store = {
    get() { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } },
    set(v) { try { localStorage.setItem(TOKEN_KEY, v); } catch {} },
    clear() { try { localStorage.removeItem(TOKEN_KEY); } catch {} },
  };
  let token = store.get();

  // ---------- base64 <-> UTF-8
  const fromB64 = (b64) =>
    new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const toB64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };

  async function gh(method, body) {
    const r = await fetch(method === "GET" ? `${API}?ref=${C.branch}&t=${Date.now()}` : API, {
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

  // ---------- estado
  let data = { categorias: [], regalos: [] };
  let sha = null;
  let tab = "pendientes";
  let filterCat = "";

  async function load() {
    const res = await gh("GET");
    sha = res.sha;
    data = JSON.parse(fromB64(res.content));
    data.categorias ||= [];
    data.regalos ||= [];
    // categorías que existan en regalos pero no en la lista
    data.regalos.forEach((r) => { if (r.categoria && !data.categorias.includes(r.categoria)) data.categorias.push(r.categoria); });
  }

  // ---------- guardar (automático, agrupando cambios seguidos)
  let saveTimer = null, saving = false, pending = false;
  function setStatus(txt, err) {
    const s = $("#status");
    s.textContent = txt;
    s.classList.toggle("err", !!err);
  }
  function changed() {
    render();
    pending = true;
    setStatus("Cambios sin guardar…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 900);
  }
  async function save() {
    if (saving) { saveTimer = setTimeout(save, 500); return; }
    if (!pending) return;
    saving = true; pending = false;
    setStatus("Guardando…");
    try {
      const res = await gh("PUT", {
        message: "Actualizar wishlist",
        content: toB64(JSON.stringify(data, null, 2) + "\n"),
        sha,
        branch: C.branch,
      });
      sha = res.content.sha;
      setStatus(pending ? "Cambios sin guardar…" : "Guardado ✓");
    } catch (e) {
      pending = true;
      if (e.status === 409 || e.status === 422) {
        setStatus("Se cambió desde otro lado. Recarga la página.", true);
      } else if (e.status === 401 || e.status === 403) {
        setStatus("La llave ya no funciona. Desconecta y vuelve a conectar.", true);
      } else {
        setStatus("No se pudo guardar. Reintentando…", true);
        saveTimer = setTimeout(save, 4000);
      }
    } finally {
      saving = false;
    }
  }
  window.addEventListener("beforeunload", (e) => { if (pending || saving) { e.preventDefault(); e.returnValue = ""; } });

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- render
  const count = (cat) => data.regalos.filter((r) => r.categoria === cat).length;

  function rowHTML(r, i) {
    const img = safeUrl(r.imagen);
    return `
      <div class="row-item" data-id="${esc(r.id)}">
        <div class="thumb" style="--tint:${tints[i % tints.length]}">${img ? `<img src="${esc(img)}" alt="" />` : esc(r.emoji || "🎁")}</div>
        <div>
          <div class="r-name">${esc(r.nombre)}</div>
          <div class="r-meta">
            <span class="cat">${esc(r.categoria || "Sin categoría")}</span>
            <span>${money(typeof r.precio === "number" ? r.precio : null)}</span>
            ${dots(r.ganas || 1)}
          </div>
        </div>
        <div class="r-actions">
          ${r.recibido
            ? `<button class="mini" data-act="unget">Regresar a la lista</button>`
            : `<button class="mini primary" data-act="get">Ya lo recibí</button>`}
          <button class="mini" data-act="edit">Editar</button>
          <button class="mini danger" data-act="del">Eliminar</button>
        </div>
      </div>`;
  }

  function render() {
    const pend = data.regalos.filter((r) => !r.recibido);
    const rec = data.regalos.filter((r) => r.recibido);
    $("#nPend").textContent = pend.length;
    $("#nRec").textContent = rec.length;
    $("#nCat").textContent = data.categorias.length;

    // filtro por categoría
    const sel = $("#aCat");
    sel.innerHTML = `<option value="">Todas las categorías</option>` +
      data.categorias.map((c) => `<option ${c === filterCat ? "selected" : ""}>${esc(c)}</option>`).join("");
    if (filterCat && !data.categorias.includes(filterCat)) filterCat = "";

    const idx = (r) => data.regalos.indexOf(r);
    const shown = pend.filter((r) => !filterCat || r.categoria === filterCat);
    $("#listPend").innerHTML = shown.length
      ? shown.map((r) => rowHTML(r, idx(r))).join("")
      : `<p class="empty-a">${pend.length ? "Nada en esta categoría." : "Aún no hay regalos. Agrega el primero ✦"}</p>`;
    $("#listRec").innerHTML = rec.length
      ? rec.map((r) => rowHTML(r, idx(r))).join("")
      : `<p class="empty-a">Todavía nada. Cuando recibas algo, márcalo y aparecerá aquí.</p>`;

    $("#catList").innerHTML = data.categorias.length
      ? data.categorias.map((c, i) => `
        <div class="cat-row" data-i="${i}">
          <input value="${esc(c)}" aria-label="Nombre de categoría" maxlength="40" />
          <small>${count(c)} ${count(c) === 1 ? "regalo" : "regalos"}</small>
          <div class="r-actions">
            <button class="mini" data-cact="up" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
            <button class="mini" data-cact="down" ${i === data.categorias.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
            <button class="mini danger" data-cact="del">Eliminar</button>
          </div>
        </div>`).join("")
      : `<p class="empty-a">Sin categorías todavía.</p>`;
  }

  // ---------- pestañas
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    tab = b.dataset.tab;
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll(".tab").forEach((s) => (s.hidden = s.id !== "tab-" + tab));
  });
  $("#aCat").addEventListener("change", (e) => { filterCat = e.target.value; render(); });

  // ---------- acciones en regalos
  function onListClick(e) {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const id = b.closest(".row-item").dataset.id;
    const r = data.regalos.find((x) => x.id === id);
    if (!r) return;
    const act = b.dataset.act;
    if (act === "get") { r.recibido = true; changed(); toast("Movido a “Ya recibí”"); }
    if (act === "unget") { r.recibido = false; changed(); toast("De vuelta en la lista"); }
    if (act === "edit") openForm(r);
    if (act === "del" && confirm(`¿Eliminar “${r.nombre}”? No se puede deshacer.`)) {
      data.regalos = data.regalos.filter((x) => x !== r);
      changed();
      toast("Eliminado");
    }
  }
  $("#listPend").addEventListener("click", onListClick);
  $("#listRec").addEventListener("click", onListClick);

  // ---------- categorías
  $("#catForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#catNew").value.trim();
    if (!v) return;
    if (data.categorias.some((c) => c.toLowerCase() === v.toLowerCase())) return toast("Esa categoría ya existe");
    data.categorias.push(v);
    $("#catNew").value = "";
    changed();
  });
  $("#catList").addEventListener("change", (e) => {
    const row = e.target.closest(".cat-row");
    if (!row || e.target.tagName !== "INPUT") return;
    const i = +row.dataset.i, old = data.categorias[i], v = e.target.value.trim();
    if (!v || v === old) { e.target.value = old; return; }
    if (data.categorias.some((c, k) => k !== i && c.toLowerCase() === v.toLowerCase())) {
      e.target.value = old; return toast("Esa categoría ya existe");
    }
    data.categorias[i] = v;
    data.regalos.forEach((r) => { if (r.categoria === old) r.categoria = v; });
    if (filterCat === old) filterCat = v;
    changed();
  });
  $("#catList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cact]");
    if (!b) return;
    const i = +b.closest(".cat-row").dataset.i, c = data.categorias[i], a = b.dataset.cact;
    if (a === "up" && i > 0) [data.categorias[i - 1], data.categorias[i]] = [data.categorias[i], data.categorias[i - 1]];
    else if (a === "down" && i < data.categorias.length - 1) [data.categorias[i + 1], data.categorias[i]] = [data.categorias[i], data.categorias[i + 1]];
    else if (a === "del") {
      const n = count(c);
      const msg = n
        ? `¿Eliminar “${c}”? Sus ${n} ${n === 1 ? "regalo pasará" : "regalos pasarán"} a “Otros”.`
        : `¿Eliminar “${c}”?`;
      if (!confirm(msg)) return;
      data.categorias.splice(i, 1);
      if (n) {
        data.regalos.forEach((r) => { if (r.categoria === c) r.categoria = "Otros"; });
        if (!data.categorias.includes("Otros")) data.categorias.push("Otros");
      }
    } else return;
    changed();
  });

  // ---------- formulario
  const dlg = $("#itemDlg"), form = $("#itemForm");
  let editing = null;
  const NEW = "__nueva__";

  function fillCats(selected) {
    const opts = data.categorias.map((c) => `<option ${c === selected ? "selected" : ""}>${esc(c)}</option>`).join("");
    $("#fCat").innerHTML = opts + `<option value="${NEW}" ${!data.categorias.length ? "selected" : ""}>+ Nueva categoría…</option>`;
    $("#newCatWrap").hidden = $("#fCat").value !== NEW;
  }
  $("#fCat").addEventListener("change", () => {
    $("#newCatWrap").hidden = $("#fCat").value !== NEW;
    if ($("#fCat").value === NEW) $("#fNewCat").focus();
  });

  function updatePreview() {
    const img = safeUrl(form.imagen.value.trim());
    $("#preview").innerHTML = img ? `<img src="${esc(img)}" alt="" onerror="this.replaceWith('⚠️')" />` : esc(form.emoji.value.trim() || "🎁");
  }
  form.imagen.addEventListener("input", updatePreview);
  form.emoji.addEventListener("input", updatePreview);

  function openForm(r) {
    editing = r || null;
    $("#formTitle").textContent = r ? "Editar regalo" : "Nuevo regalo";
    form.reset();
    $("#fNewCat").value = "";
    fillCats(r ? r.categoria : filterCat || data.categorias[0]);
    if (r) {
      form.nombre.value = r.nombre || "";
      form.precio.value = typeof r.precio === "number" ? r.precio : "";
      form.querySelector(`input[name=ganas][value="${r.ganas || 1}"]`).checked = true;
      form.link.value = r.link || "";
      form.imagen.value = r.imagen || "";
      form.emoji.value = r.emoji || "";
      form.notas.value = r.notas || "";
      form.recibido.checked = !!r.recibido;
    } else {
      form.recibido.checked = tab === "recibidos";
    }
    updatePreview();
    dlg.showModal();
    setTimeout(() => form.nombre.focus(), 50);
  }
  $("#addBtn").addEventListener("click", () => openForm(null));
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let cat = $("#fCat").value;
    if (cat === NEW) {
      cat = $("#fNewCat").value.trim();
      if (!cat) { $("#fNewCat").focus(); return toast("Escribe el nombre de la categoría"); }
      const exist = data.categorias.find((c) => c.toLowerCase() === cat.toLowerCase());
      if (exist) cat = exist; else data.categorias.push(cat);
    }
    const precio = form.precio.value === "" ? null : Math.max(0, Math.round(+form.precio.value));
    const vals = {
      nombre: form.nombre.value.trim(),
      categoria: cat,
      precio,
      ganas: +form.querySelector("input[name=ganas]:checked").value,
      link: form.link.value.trim(),
      imagen: form.imagen.value.trim(),
      emoji: form.emoji.value.trim() || "🎁",
      notas: form.notas.value.trim(),
      recibido: form.recibido.checked,
    };
    if (!vals.nombre) return;
    if (editing) Object.assign(editing, vals);
    else data.regalos.unshift({ id: uid(), ...vals });
    dlg.close();
    changed();
    toast(editing ? "Cambios guardados" : "Regalo agregado");
  });

  // ---------- conectar / desconectar
  async function start() {
    if (!token) { $("#setup").hidden = false; return; }
    $("#app").hidden = false;
    setStatus("Cargando…");
    try {
      await load();
      render();
      setStatus("Guardado ✓");
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        store.clear(); token = "";
        $("#app").hidden = true; $("#setup").hidden = false;
        showSetupErr("Esa llave no funciona o ya expiró. Crea una nueva.");
      } else if (e.status === 404) {
        setStatus("No encontré items.json en el repo, o la llave no tiene acceso a Wishlist.", true);
      } else {
        setStatus("No se pudo conectar. Revisa tu internet y recarga.", true);
      }
    }
  }
  function showSetupErr(m) { const el = $("#setupErr"); el.textContent = m; el.hidden = false; }

  $("#setupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("#tokenInput").value.trim();
    if (!t) return;
    token = t;
    try {
      await gh("GET");
      store.set(t);
      $("#tokenInput").value = "";
      $("#setup").hidden = true;
      start();
    } catch (err) {
      token = "";
      showSetupErr(
        err.status === 404
          ? "La llave funciona, pero no tiene acceso al repo Wishlist. Revisa el paso 3."
          : "No pude conectar con esa llave. Revisa que la copiaste completa y que tenga permiso de Contents."
      );
    }
  });
  $("#logout").addEventListener("click", () => {
    if (!confirm("¿Desconectar este dispositivo? Tendrás que pegar la llave otra vez para editar.")) return;
    store.clear();
    location.reload();
  });

  start();
})();
