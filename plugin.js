const BASE = "https://pelisjuanita.com/tv/app/";
const SITIO = "https://pelisjuanita.com/";
const IMG = "https://image.tmdb.org/t/p/w500";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36";
const VER = "9";
const HLS = "application/vnd.apple.mpegurl";
const CF = /just a moment|cf-chl|challenge-platform/i;
const enc = encodeURIComponent;

const CLAVE = "TuClaveSecretaSuperSeguraParaSer";
const IV = "1234567890123456";

const GEN = {
  accion: "accion", "acción": "accion", comedia: "comedia", drama: "drama", terror: "terror",
  suspenso: "suspense", suspense: "suspense", romance: "romance", crimen: "crimen",
  documental: "documental", animacion: "animacion", "animación": "animacion", anime: "anime",
  familia: "familia", aventura: "aventura", fantasia: "fantasia", "fantasía": "fantasia",
  misterio: "misterio", "ciencia ficcion": "ciencia-ficcion", "ciencia ficción": "ciencia-ficcion",
  belica: "belica", "bélica": "belica", western: "western", historia: "historia",
  musica: "musica", "música": "musica", infantil: "infantil", "pelicula de tv": "otros",
};
const gen = (s) =>
  [...new Set(String(s || "").split(",").map((g) => GEN[g.trim().toLowerCase()]).filter(Boolean))].slice(0, 5);

const log = (t) => { try { kino.log(t); } catch (e) {} };
const saneado = (r) => String(r).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

function trocear(ref) {
  const s = String(ref);
  if (s.indexOf("|") >= 0) {
    const p = s.split("|");
    return { tipo: p[0], id: p[1], temp: p[2], ep: p[3] };
  }
  return { tipo: s.charAt(0), id: s.slice(2) };
}

const img = (u) => {
  const s = String(u || "");
  if (!s) return undefined;
  return /^https?:\/\//i.test(s) ? s : IMG + (s.charAt(0) === "/" ? s : "/" + s);
};

const cabeceras = () => ({
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "es-419,es;q=0.9",
  Referer: SITIO + "tv/app/",
  "User-Agent": UA,
});

async function cuerpo(r) {
  try { if (r && typeof r.text === "function") return await r.text(); } catch (e) {}
  if (r && typeof r.text === "string") return r.text;
  if (r && typeof r.body === "string") return r.body;
  return "";
}

function limpiar(h) {
  const m = /<pre[^>]*>([\s\S]*?)<\/pre>/i.exec(String(h || ""));
  const t = m ? m[1] : String(h || "");
  return t.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

const urlDe = (path) => BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "app_version=" + VER;

async function crudo(url, hdrs) {
  try {
    const r = await kino.fetch(url, { headers: hdrs });
    return { status: r.status, t: await cuerpo(r) };
  } catch (e) {
    return { status: 0, t: String((e && e.code) || e) };
  }
}

async function diag() {
  const v = await crudo(BASE + "version.php", { "User-Agent": UA });
  let seed = "";
  try { seed = (JSON.parse(v.t) || {}).sec_seed || ""; } catch (e) {}
  log("diag seed=" + String(seed).slice(0, 40));

  const b = BASE + "movies.php?orden=recientes&pagina=1&app_version=" + VER;
  const K = CLAVE;
  const casos = [
    ["1 key", b + "&key=" + enc(K), {}],
    ["2 llave", b + "&llave=" + enc(K), {}],
    ["3 hdr-api", b, { "X-Api-Key": K }],
    ["4 hdr-auth", b, { Authorization: "Bearer " + K }],
    ["5 md5a", b + "&sec=" + kino.crypto.hash("md5", seed + K), {}],
    ["6 md5b", b + "&sec=" + kino.crypto.hash("md5", K + seed), {}],
  ];
  for (const c of casos) {
    const r = await crudo(c[1], Object.assign({ "User-Agent": UA }, c[2]));
    log("diag " + c[0] + "=" + r.status + " " + r.t.slice(0, 40).replace(/\s+/g, " "));
  }
}

async function soloFetch(path) {
  const r = await kino.fetch(urlDe(path), { headers: cabeceras() });
  const t = await cuerpo(r);
  const corto = path.split("?")[0];
  if (r.status !== 200) {
    log("api " + corto + "=" + r.status + " " + t.slice(0, 60).replace(/\s+/g, " "));
    throw kino.error("unavailable", "http " + r.status);
  }
  if (CF.test(t)) { log("api " + corto + " cf"); throw kino.error("blocked", "cf"); }
  try { return JSON.parse(t); }
  catch (e) { log("api " + corto + " no json len=" + t.length); throw kino.error("unavailable", "no json"); }
}

async function api(path, marca) {
  const corto = path.split("?")[0];
  try { return await soloFetch(path); } catch (e) {
    if (e && e.code !== "blocked" && e.code !== "unavailable") throw e;
  }
  const url = urlDe(path);
  const w = marca + "|error";
  let pg = await kino.browser.page(url, { waitFor: w, timeoutMs: 14000 });
  let t = limpiar(pg.html);
  if (CF.test(t)) {
    log("page cf, reintento " + corto);
    pg = await kino.browser.page(url, { waitFor: w, timeoutMs: 18000 });
    t = limpiar(pg.html);
  }
  const a = t.search(/[{\[]/);
  const b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  log("page " + corto + " len=" + t.length + " json=" + (a >= 0 && b > a ? 1 : 0));
  if (a < 0 || b < a) throw kino.error("unavailable", "respuesta sin json");
  const j = JSON.parse(t.slice(a, b + 1));
  if (j && j.error) throw kino.error("unavailable", String(j.message || "error"));
  return j;
}

function descifrar(v) {
  const out = [];
  const uno = (s) => {
    const b64 = atob(String(s).replace(/\s+/g, ""));
    const txt = kino.crypto.decrypt("aes-256-cbc", { key: CLAVE, iv: IV, data: b64 });
    const o = JSON.parse(txt);
    (Array.isArray(o) ? o : [o]).forEach((x) => { if (x && (x.url || x.link)) out.push(x); });
  };
  if (typeof v === "string" && v) { try { uno(v); } catch (e) {} }
  else if (Array.isArray(v) && v.length) {
    if (typeof v[0] === "string") v.forEach((s) => { try { uno(s); } catch (e) {} });
    else v.forEach((x) => { if (x && (x.url || x.link)) out.push(x); });
  }
  return out;
}

const nombre = (s, i) => {
  const n = String(s.server_name || s.ServerName || s.nombre || "").trim();
  return n && n.toLowerCase() !== "unknown" ? n : "Servidor " + (i + 1);
};

function item(x) {
  const tipo = String(x.tipo || "").toUpperCase();
  if (!x || !x.slug || tipo === "TV" || tipo === "LIVE") return null;
  const serie = tipo === "SERIES";
  const ref = (serie ? "s|" : "p|") + x.slug;
  return {
    id: saneado(ref),
    ref,
    title: x.titulo || x.nombre || "Título",
    kind: serie ? "series" : "movie",
    year: (x.anio || "").slice(0, 4) || undefined,
    poster: img(x.imagen),
    backdrop: img(x.imagen),
    rating: Number(x.votos) || undefined,
    quality: (x.calidad || "").trim() || undefined,
    genres: gen(x.genero),
  };
}

async function buscar(path) {
  const j = await api(path, "datos");
  return (j.datos || []).map(item).filter(Boolean);
}

async function fichaPorSlug(slug) {
  const variantes = [String(slug).replace(/-/g, " "), String(slug)];
  for (const v of variantes) {
    try {
      const j = await soloFetch("buscar.php?q=" + enc(v) + "&pagina=1");
      const d = j.datos;
      const arr = Array.isArray(d) ? d : d ? [d] : [];
      log("ficha q=" + v + " n=" + arr.length);
      if (!arr.length) continue;
      const x = arr.find((o) => o && o.slug === slug) || arr[0];
      if (!x) continue;
      log("campos=" + Object.keys(x).join(",").slice(0, 200) + " srv=" + (x.servidores ? 1 : 0));
      if (x.servidores) return x;
    } catch (e) {
      log("ficha fallo " + ((e && e.code) || e));
    }
  }
  return null;
}

export async function home() {
  log("home v1.1.8");

  let pool = [];
  try {
    const j = await soloFetch("home.php");
    for (const s of j.sections || []) {
      (s.data || []).forEach((x) => { const i = item(x); if (i) pool.push(i); });
    }
    log("home secciones=" + pool.length);
  } catch (e) {
    log("home.php fallo " + ((e && e.code) || e));
  }

  if (!pool.length) {
    const semillas = ["a", "e", "o", "la", "el", "de"];
    for (const s of semillas) {
      try {
        const l = await buscar("buscar.php?q=" + enc(s) + "&pagina=1");
        l.forEach((i) => pool.push(i));
      } catch (e) {}
      if (pool.length > 240) break;
    }
    const visto = new Set();
    pool = pool.filter((i) => (visto.has(i.ref) ? false : (visto.add(i.ref), true)));
    log("home semillas=" + pool.length);
  }

  if (!pool.length) throw kino.error("unavailable", "sin catálogo", {
    userMessage: "Pelisjuanita no devolvió catálogo; vuelve a intentarlo en un momento.",
  });

  const pelis = pool.filter((i) => i.kind === "movie").slice(0, 30);
  const series = pool.filter((i) => i.kind === "series").slice(0, 30);
  const rows = [];
  if (pelis.length) rows.push({ id: "r-pelis", title: "Películas", genre: "peliculas", items: pelis });
  if (series.length) rows.push({ id: "r-series", title: "Series", genre: "series", items: series });
  log("home filas=" + rows.length);
  return rows;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  log("buscar " + q);
  const its = await buscar("buscar.php?q=" + enc(q) + "&pagina=1");
  log("buscar n=" + its.length);
  return its.slice(0, 100);
}

export async function episodes(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  log("eps " + p.id + " t=" + (p.temp || 1));
  const j = await api("series.php?slug=" + enc(p.id), "temporadas");
  const d = j.episodio || j.datos || j.serie || j;
  const temps = Math.max(1, parseInt(d.temporadas ?? d.temp ?? "1", 10) || 1);
  const t = Math.min(Math.max(1, Number(p.temp) || 1), Math.min(temps, 60));
  const e = await api("series.php?slug=" + enc(p.id) + "&t=" + t, "episodios");
  const eps = Array.isArray(e.episodios) ? e.episodios : Array.isArray(e.datos) ? e.datos : [];
  log("eps n=" + eps.length + " temp=" + temps);

  return {
    series: {
      title: d.nombre || d.titulo,
      overview: d.sinopsis,
      poster: img(d.img_frente),
      backdrop: img(d.img_fondo || d.img_frente),
      year: (d["año"] || "").slice(0, 4) || undefined,
      rating: Number(d.votos) || undefined,
      genres: gen(d.genero),
    },
    episodes: eps.map((x, i) => {
      const n = Number(x.enum ?? x.e ?? i + 1);
      return {
        id: saneado("e|" + p.id + "|" + t + "|" + n),
        ref: "e|" + p.id + "|" + t + "|" + n,
        season: t,
        number: n,
        title: x.titulo || x.title || "Capítulo " + n,
      };
    }),
    seasons: Array.from({ length: Math.min(temps, 60) }, (_, i) => ({
      id: "s" + (i + 1),
      ref: "s|" + p.id + "|" + (i + 1),
      title: "Temporada " + (i + 1),
      number: i + 1,
      current: i + 1 === t,
    })),
  };
}

function armar(url, headers, dur, srv) {
  const stream = { url, headers, label: srv };
  if (/\.m3u8(\?|$)/i.test(url)) stream.mime = HLS;
  if (dur > 60000) {
    stream.durationMs = dur;
    stream.skip = { endingStartMs: Math.max(15000, dur - 30000) };
  }
  return stream;
}

export async function resolve(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  log("resolve " + p.tipo + " " + p.id);
  await diag();

  let datos = null, lista = [];

  if (p.tipo === "p") {
    const f = await fichaPorSlug(p.id);
    if (f) {
      datos = f;
      lista = descifrar(f.servidores);
      log("por ficha srv=" + lista.length);
    }
  }

  if (!lista.length) {
    if (p.tipo === "e") {
      const j = await api("series.php?slug=" + enc(p.id) + "&t=" + p.temp + "&e=" + p.ep, "servidores");
      datos = j;
      lista = descifrar(j && j.servidores);
    } else {
      const j = await api("movies.php?slug=" + enc(p.id), "servidores");
      datos = j && (j.datos || j);
      lista = descifrar(datos && datos.servidores);
    }
  }

  log("srv=" + lista.length);
  if (!lista.length) throw kino.error("unavailable", "sin servidores", {
    userMessage: "Este título no tiene servidores disponibles ahora mismo.",
  });

  const dur = Math.round(Number(datos && (datos.duracion || datos.runtime) || 0) * 60000);

  for (let i = 0; i < lista.length; i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (/\.(m3u8|mp4)(\?|$)/i.test(u)) {
      log("directo " + nombre(lista[i], i));
      return armar(u, { "User-Agent": UA }, dur, nombre(lista[i], i));
    }
  }

  let ultimo = null;
  for (let i = 0; i < Math.min(lista.length, 3); i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (!u) continue;
    try {
      log("captura " + nombre(lista[i], i));
      const pg = await kino.browser.capture(u, { timeoutMs: 22000 });
      const m = (pg.media || []).find((x) => /\.(m3u8|mp4)(\?|$)/i.test(String(x.url || "")));
      if (m && m.url) return armar(m.url, m.headers || { "User-Agent": UA }, dur, nombre(lista[i], i));
      log("captura sin media");
    } catch (e) {
      ultimo = e;
      log("captura fallo " + ((e && e.code) || e));
      if (e && (e.code === "busy" || e.code === "blocked")) break;
    }
  }
  throw kino.error("unavailable", (ultimo && ultimo.code) || "sin enlace", {
    userMessage: "Los servidores de este título no dieron enlace; prueba otro momento.",
  });
}