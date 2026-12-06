const BASE = "https://pelisjuanita.com/tv/app/";
const SITIO = "https://pelisjuanita.com/";
const IMG = "https://image.tmdb.org/t/p/w500";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36";
const VER = "6";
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

async function crudo(url, hdrs, post) {
  try {
    const r = await kino.fetch(url, post ? { method: "POST", headers: hdrs, body: post } : { headers: hdrs });
    return { status: r.status, t: await cuerpo(r) };
  } catch (e) {
    return { status: 0, t: String((e && e.code) || e) };
  }
}

async function diag() {
  const b = BASE + "movies.php?orden=recientes&pagina=1&app_version=" + VER;
  const r1 = await crudo(BASE + "version.php", { "User-Agent": UA, Accept: "application/json" });
  log("diag G version=" + r1.status + " " + r1.t.slice(0, 90).replace(/\s+/g, " "));

  const casos = [
    ["H xhr", b, { Referer: SITIO + "tv/app/", "User-Agent": UA, "X-Requested-With": "XMLHttpRequest" }],
    ["I origin", b, { Referer: SITIO + "tv/", Origin: "https://pelisjuanita.com", "User-Agent": UA }],
    ["J wv", b, { Referer: SITIO + "tv/app/", "User-Agent": UA.replace("Mobile Safari/537.36", "Mobile Safari/537.36; wv)") }],
    ["L sec", b, {
      Referer: SITIO + "tv/app/", "User-Agent": UA,
      "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty",
    }],
  ];
  for (const c of casos) {
    const r = await crudo(c[1], c[2]);
    log("diag " + c[0] + "=" + r.status + " " + r.t.slice(0, 55).replace(/\s+/g, " "));
  }

  const rp = await crudo(BASE + "movies.php", { Referer: SITIO + "tv/app/", "User-Agent": UA }, "orden=recientes&pagina=1&app_version=" + VER);
  log("diag K post=" + rp.status + " " + rp.t.slice(0, 55).replace(/\s+/g, " "));
}

async function soloFetch(path) {
  const r = await kino.fetch(urlDe(path), { headers: cabeceras() });
  const t = await cuerpo(r);
  const corto = path.split("?")[0];
  if (r.status !== 200) {
    log("api " + corto + "=" + r.status + " " + t.slice(0, 70).replace(/\s+/g, " "));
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
  let pg = await kino.browser.page(url, { waitFor: marca, timeoutMs: 14000 });
  let t = limpiar(pg.html);
  if (CF.test(t)) {
    log("page cf, reintento " + corto);
    pg = await kino.browser.page(url, { waitFor: marca, timeoutMs: 18000 });
    t = limpiar(pg.html);
  }
  const a = t.search(/[{\[]/);
  const b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  log("page " + corto + " len=" + t.length + " json=" + (a >= 0 && b > a ? 1 : 0));
  if (a < 0 || b < a) throw kino.error("unavailable", "respuesta sin json");
  return JSON.parse(t.slice(a, b + 1));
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

async function fila(titulo, path, genero) {
  try {
    const j = await soloFetch(path);
    const its = (j.datos || j.items || []).map(item).filter(Boolean).slice(0, 30);
    log("fila " + titulo + " n=" + its.length);
    return its.length ? { id: "r-" + saneado(titulo), title: titulo, genre: genero, items: its } : null;
  } catch (e) {
    log("fila " + titulo + " fallo " + ((e && e.code) || e));
    return null;
  }
}

export async function home() {
  log("home inicio");
  await diag();

  const rows = [];
  try {
    const j = await soloFetch("home.php");
    for (const s of j.sections || []) {
      const its = (s.data || []).map(item).filter(Boolean).slice(0, 30);
      if (its.length) rows.push({ id: "r" + rows.length, title: s.categoria || "Destacados", genre: its[0].kind === "series" ? "series" : "peliculas", items: its });
      if (rows.length >= 20) break;
    }
    log("home secciones=" + rows.length);
  } catch (e) {
    log("home.php fallo " + ((e && e.code) || e));
  }

  if (!rows.length) {
    const lote = await Promise.all([
      fila("Recientes", "movies.php?orden=recientes&pagina=1", "peliculas"),
      fila("Populares", "movies.php?orden=populares&pagina=1", "peliculas"),
      fila("Series", "series.php?orden=recientes&pagina=1", "series"),
    ]);
    lote.forEach((f) => { if (f) rows.push(f); });
  }

  log("home filas=" + rows.length);
  if (!rows.length) throw kino.error("unavailable", "sin catálogo", {
    userMessage: "Pelisjuanita no devolvió catálogo; vuelve a intentarlo en un momento.",
  });
  return rows;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  log("buscar " + q);
  const j = await api("buscar.php?q=" + enc(q) + "&pagina=1", "datos");
  const its = (j.datos || []).map(item).filter(Boolean).slice(0, 100);
  log("buscar n=" + its.length);
  return its;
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

  let datos = null, lista = [];
  if (p.tipo === "e") {
    const j = await api("series.php?slug=" + enc(p.id) + "&t=" + p.temp + "&e=" + p.ep, "servidores");
    datos = j;
    lista = descifrar(j && j.servidores);
  } else {
    const j = await api("movies.php?slug=" + enc(p.id), "servidores");
    datos = j && (j.datos || j);
    lista = descifrar(datos && datos.servidores);
  }
  log("srv=" + lista.length);
  if (!lista.length) throw kino.error("unavailable", "sin servidores", {
    userMessage: "Este título no tiene servidores disponibles ahora mismo.",
  });

  const dur = Math.round(Number(datos && datos.duracion || 0) * 60000);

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
      const m = (pg.media || []).find((x) => /\.(m3u8|mp4)(?|$)/i.test(String(x.url || "")));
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