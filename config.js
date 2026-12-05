// Dónde viven los datos de la wishlist.
window.WL_CONFIG = {
  owner: "nanifranco",
  repo: "Wishlist",
  branch: "main",
  path: "items.json",
};

// Lee items.json: primero directo de GitHub (siempre lo más nuevo),
// y si falla, la copia publicada junto a la página.
window.loadWishlist = async function () {
  const c = window.WL_CONFIG;
  const api = `https://api.github.com/repos/${c.owner}/${c.repo}/contents/${c.path}?ref=${c.branch}`;
  try {
    const r = await fetch(api, { headers: { Accept: "application/vnd.github.raw+json" }, cache: "no-store" });
    if (r.ok) return await r.json();
  } catch {}
  const r = await fetch(c.path + "?v=" + Date.now(), { cache: "no-store" });
  return await r.json();
};
