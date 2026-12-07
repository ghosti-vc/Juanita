const BASE = "https://pelisjuanita.com/tv/app/";
const SITIO = "https://pelisjuanita.com/";
const IMG = "https://image.tmdb.org/t/p/w500";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36";
const VER = "9";
const HLS = "application/vnd.apple.mpegurl";
const CF = /just a moment|cf-chl|challenge-platform/i;
const enc = encodeURIComponent;

const CERT = "9381e4d77c1d42a3d02472331249bed8e76a8df6af7082214ea8fcfc30aa653d";
const PKG = "com.pelisjuanita.app";
let SEED = "pj_seed_ncuJEqlQ2784Z4hxGw0X";
let sembrado = false;

const CLAVE = "TuClaveSecretaSuperSeguraParaSer";
const IV = "1234567890123456";

const VX_EMBED = "https://embed69.org/f/";
const VX_IMDB = "https://v2.sg.media-imdb.com/suggestion/t/";
const VX_REF = "https://sololatino.net/";
const VX_SALT = "6d07665b9850a0db";

const T_ESPERA = 6000;
const T_CAPTURA = 9000;
const T_CACHE = 7200000;

const GEN = {
  "acción": "accion", accion: "accion", aventura: "aventura", "animación": "animacion",
  anime: "anime", comedia: "comedia", crimen: "crimen", documental: "documental", drama: "drama",
  familia: "familia", "fantasía": "fantasia", guerra: "guerra", historia: "historia",
  infantil: "infantil", misterio: "misterio", "música": "musica", romance: "romance",
  suspense: "suspense", terror: "terror", western: "western",
};

const PREF = ["voe.", "seriesplayer.", "superplayer.", "dr0pstream.", "morencius.", "streamwish.", "callistanise."];

function log(m) { try { kino.log(m); } catch (x) {} }

const get = async (k) => { try { return await kino.storage.get(k); } catch (e) { return null; } };
const set = async (k, v) => { try { await kino.storage.set(k, v); } catch (e) {} };

async function cuerpo(r) {
  try { if (r && typeof r.text === "function") return await r.text(); } catch (e) {}
  if (r && typeof r.text === "string") return r.text;
  if (r && typeof r.body === "string") return r.body;
  return "";
}

const cabeceras = () => ({
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "es-419,es;q=0.9",
  Referer: SITIO + "tv/",
  Origin: "https://pelisjuanita.com",
  "User-Agent": UA,
});

function token() {
  const m = Math.floor(Date.now() / 60000);
  return kino.crypto.hash("sha256", CERT + ":" + PKG + "::" + SEED + ":" + m) + "." + m;
}

const urlDe = (path) =>
  BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "app_version=" + VER + "&pj_token=" + enc(token());

async function sembrar(forzar) {
  if (sembrado && !forzar) return SEED;
  sembrado = true;
  const c = await get("seed");
  if (!forzar && c) {
    try {
      const o = JSON.parse(c);
      if (o && o.v && Date.now() - o.t < 600000) { SEED = o.v; return SEED; }
    } catch (e) {}
  }
  try {
    const r = await kino.fetch(BASE + "version.php", { headers: { "User-Agent": UA } });
    const j = JSON.parse(await cuerpo(r));
    if (j && j.sec_seed) {
      SEED = String(j.sec_seed);
      await set("seed", JSON.stringify({ v: SEED, t: Date.now() }));
      log("semilla " + SEED);
    }
  } catch (e) { log("semilla fallo " + ((e && e.code) || e)); }
  return SEED;
}

async function soloFetch(path, reintento) {
  const corto = path.split("?")[0];
  let r = null, t = "";
  try {
    r = await kino.fetch(urlDe(path), { headers: cabeceras() });
    t = await cuerpo(r);
  } catch (e) {
    log("red " + corto + " " + ((e && e.code) || e));
    throw kino.error("unavailable", "red");
  }
  if (r.status === 403 && reintento !== false) {
    log("403 en " + corto + ", semilla nueva");
    await sembrar(true);
    return soloFetch(path, false);
  }
  if (r.status !== 200) {
    log("api " + corto + "=" + r.status + " " + t.slice(0, 60).replace(/\s+/g, " "));
    throw kino.error("unavailable", "http " + r.status);
  }
  if (CF.test(t)) { log("api " + corto + " cf"); throw kino.error("blocked", "cf"); }
  try { return JSON.parse(t); }
  catch (e) { log("api " + corto + " no json len=" + t.length); throw kino.error("unavailable", "no json"); }
}

async function api(path) {
  await sembrar(false);
  return soloFetch(path, true);
}

function pick(o) {
  for (let i = 1; i < arguments.length; i++) {
    const k = arguments[i];
    if (o && o[k] != null && o[k] !== "") return o[k];
  }
  return null;
}

const img = (u) => {
  const s = String(u || "");
  if (!s) return undefined;
  return /^https?:\/\//i.test(s) ? s : IMG + (s.charAt(0) === "/" ? s : "/" + s);
};

const saneado = (r) => String(r).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

function trocear(ref) {
  const s = String(ref);
  if (s.indexOf("|") >= 0) {
    const p = s.split("|");
    return { tipo: p[0], id: p[1], temp: p[2], ep: p[3] };
  }
  return { tipo: s.charAt(0), id: s.slice(2), temp: undefined, ep: undefined };
}

const gen = (l) => [...new Set((Array.isArray(l) ? l : []).map((g) => GEN[String(g).toLowerCase()]).filter(Boolean))].slice(0, 5);

function item(x) {
  if (!x || typeof x !== "object") return null;
  const slug = String(pick(x, "slug", "id") || "");
  const titulo = pick(x, "nombre", "titulo", "title");
  if (!slug || !titulo) return null;
  const tipo = String(pick(x, "tipo", "type") || "").toLowerCase();
  const serie = tipo.indexOf("serie") >= 0 || !!pick(x, "temporadas", "temporada");
  const ref = (serie ? "s|" : "p|") + slug;
  const anio = parseInt(String(pick(x, "año", "anio", "year") || "").slice(0, 4), 10);
  return {
    id: saneado(ref),
    ref,
    kind: serie ? "series" : "movie",
    title: String(titulo),
    poster: img(pick(x, "img_frente", "poster", "imagen", "img", "portada")),
    year: Number.isFinite(anio) ? anio : undefined,
  };
}

function nombre(x, i) {
  const a = String(pick(x, "server_name", "ServerName") || "").trim();
  if (a && a.toLowerCase() !== "unknown") return a;
  const b = String(pick(x, "ServerName", "server_name") || "").trim();
  if (b && b.toLowerCase() !== "unknown") return b;
  return String(pick(x, "nombre", "name") || ("Servidor " + (i + 1)));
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
  else if (Array.isArray(v)) {
    if (!v.length) return out;
    if (typeof v[0] === "string") v.forEach((s) => { try { uno(s); } catch (e) {} });
    else v.forEach((x) => { if (x && (x.url || x.link)) out.push(x); });
  }
  return out;
}

// ---------- vaquex ----------

const vxLimpiar = (s) => String(s || "").replace(/\s+/g, " ").trim();

async function vxImdb(titulo, anio, serie) {
  const q = enc(String(titulo).replace(/[^\w\s]/g, "").slice(0, 60));
  const r = await kino.fetch(VX_IMDB + q + ".json", { headers: { "User-Agent": UA } });
  if (r.status !== 200) return null;
  let d;
  try { d = JSON.parse(await cuerpo(r)); } catch (e) { return null; }

  const meta = String(anio || "").slice(0, 4);
  let mejor = null, puntos = -1;
  for (const c of (d && d.d) || []) {
    if (!c.id || !/^tt\d+$/.test(c.id)) continue;
    let p = 0;
    if (meta && String(c.y) === meta) p += 3;
    if (serie && /series/i.test(c.qid || "")) p += 2;
    if (!serie && /movie/i.test(c.qid || "")) p += 2;
    if (vxLimpiar(c.l).toLowerCase() === String(titulo).toLowerCase()) p += 4;
    if (p > puntos) { puntos = p; mejor = c; }
  }
  return mejor && puntos >= 2 ? mejor.id : null;
}

async function vxDescifrar(b64, clave) {
  const crudo = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("raw", clave.slice(0, 32), { name: "AES-CBC" }, false, ["decrypt"]);
  const claro = await crypto.subtle.decrypt({ name: "AES-CBC", iv: crudo.slice(0, 16) }, k, crudo.slice(16));
  return new TextDecoder().decode(claro).replace(/`/g, "").trim();
}

async function vaquexFuentes(datos, p) {
  const titulo = String(pick(datos, "nombre", "titulo", "title") || "").trim();
  if (!titulo) return [];
  const anio = String(pick(datos, "año", "anio", "year") || "").slice(0, 4);
  const serie = p.tipo !== "p";

  const tt = await vxImdb(titulo, anio, serie);
  if (!tt) { log("vx sin id"); return []; }
  const obj = p.tipo === "e" ? tt + "-" + (p.temp || 1) + "x" + String(p.ep).padStart(2, "0") : tt;

  const r = await kino.fetch(VX_EMBED + obj, {
    headers: { "User-Agent": UA, Referer: VX_REF, Accept: "text/html,*/*" },
  });
  if (r.status !== 200) { log("vx embed " + r.status); return []; }
  const html = await cuerpo(r);

  const ch = (/LINK_CHALLENGE\s*=\s*'([0-9a-f]+)'/i.exec(html) || [])[1];
  const dl = (/let dataLink = (\[.*?\]);/s.exec(html) || [])[1];
  if (!ch || !dl) return [];

  const clave = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ch + VX_SALT)));
  let datosEmb;
  try { datosEmb = JSON.parse(dl); } catch (e) { return []; }

  const salida = [];
  for (const idioma of datosEmb) {
    const lang = idioma.video_language || "";
    for (const s of idioma.sortedEmbeds || []) {
      try {
        const url = await vxDescifrar(s.link, clave);
        if (!/^https?:\/\//i.test(url)) continue;
        salida.push({ url, server_name: "VAQUEX " + String(s.servername).toUpperCase() + " " + lang, vx: true, lang });
      } catch (e) {}
    }
  }
  log("vx srv=" + salida.length);
  return salida.slice(0, 9);
}

// ---------- catálogo ----------

function secciones(j) {
  const out = [];
  const arr = j.secciones || j.sections || null;
  if (Array.isArray(arr)) {
    arr.forEach((s, i) => {
      if (!s || typeof s !== "object") return;
      const its = (s.items || s.datos || s.peliculas || s.series || []).map(item).filter(Boolean);
      const tit = s.titulo || s.nombre || s.title || s.seccion || ("Sección " + (i + 1));
      if (its.length) out.push({ id: "h" + i, title: String(tit), genre: "peliculas", items: its });
    });
  }
  if (!out.length) {
    const its = (j.datos || j.items || []).map(item).filter(Boolean);
    if (its.length) out.push({ id: "h0", title: "Estrenos", genre: "peliculas", items: its });
  }
  return out;
}

export async function home() {
  const c = await get("home");
  if (c) {
    try {
      const o = JSON.parse(c);
      if (o && o.v && Date.now() - o.t < 600000) return o.v;
    } catch (e) {}
  }

  let filas = [];
  try {
    const j = await api("home.php");
    filas = secciones(j);
    log("home secciones=" + filas.length);
  } catch (e) { log("home.php " + ((e && e.code) || e)); }

  if (!filas.length) {
    const fuentes = [
      ["movies.php?orden=estrenos&pagina=1", "Estrenos", "peliculas"],
      ["movies.php?orden=tendencias&pagina=1", "Tendencias", "peliculas"],
      ["movies.php?orden=populares&pagina=1", "Populares", "peliculas"],
      ["series.php?orden=estrenos&pagina=1", "Series de estreno", "series"],
      ["series.php?orden=tendencias&pagina=1", "Series en tendencia", "series"],
    ];
    for (let i = 0; i < fuentes.length; i++) {
      const f = fuentes[i];
      try {
        const j = await api(f[0]);
        const its = (j.datos || j.items || []).map(item).filter(Boolean);
        log("fila " + f[2] + " n=" + its.length);
        if (its.length) filas.push({ id: "r" + i, title: f[1], genre: f[2], items: its });
      } catch (e) { log("fila fallo " + ((e && e.code) || e)); }
    }
  }

  if (!filas.length) throw kino.error("unavailable", "home vacio", {
    userMessage: "El catálogo no respondió; vuelve a intentarlo en un minuto.",
  });
  await set("home", JSON.stringify({ t: Date.now(), v: filas }));
  return filas;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  log("buscar " + q);
  const j = await api("buscar.php?q=" + enc(q) + "&pagina=1");
  const its = (j.datos || []).map(item).filter(Boolean).slice(0, 100);
  log("buscar n=" + its.length);
  return its;
}

function tituloDe(slug) {
  return String(slug).replace(/-/g, " ").replace(/\s+\d{4}$/, "").trim();
}

async function buscarSlug(slug) {
  let j = await api("buscar.php?q=" + enc(tituloDe(slug)) + "&pagina=1");
  if (!(j.datos || []).length) {
    j = await api("buscar.php?q=" + enc(String(slug).replace(/-/g, " ")) + "&pagina=1");
  }
  return j.datos || [];
}

export async function details(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  const lista = await buscarSlug(p.id);
  const o = lista.filter((x) => String(x.slug || x.id || "") === p.id)[0] || lista[0];
  if (!o) throw kino.error("not_found", "sin ficha");

  const base = item(o) || { id: saneado(ref), ref, kind: p.tipo === "s" ? "series" : "movie", title: String(p.id) };
  const out = Object.assign({}, base);
  out.plot = o.sinopsis || undefined;
  out.backdrop = img(o.img_fondo || o.img_frente);
  out.rating = Number(o.votos) || undefined;
  if (o.genero) out.genres = gen(o.genero);
  if (out.kind === "series") {
    const temps = Math.max(1, parseInt(o.temporadas || "1", 10) || 1);
    out.seasons = Array.from({ length: Math.min(temps, 60) }, (_, i) => ({
      id: "s" + (i + 1),
      ref: "s|" + p.id + "|" + (i + 1),
      title: "Temporada " + (i + 1),
      number: i + 1,
      current: i + 1 === 1,
    }));
  }

  precargar(ref, out, p).catch(() => {});
  return out;
}

async function listaCaps(slug, t) {
  const k = "ser:" + slug + ":" + t;
  const c = await get(k);
  if (c) {
    try { return JSON.parse(c); } catch (e) {}
  }
  const j = await api("series.php?slug=" + enc(slug) + "&t=" + t);
  const eps = j.episodios || j.datos || [];
  await set(k, JSON.stringify(eps));
  return eps;
}

export async function episodes(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  log("eps " + p.id + " t=" + (p.temp || 1));
  const j = await api("series.php?slug=" + enc(p.id));
  const d = j.episodio || j.datos || j.serie || j;
  const temps = Math.max(1, parseInt(d.temporadas || "1", 10) || 1);
  const t = Math.min(Math.max(1, Number(p.temp) || 1), Math.min(temps, 60));
  const eps = await listaCaps(p.id, t);
  log("eps n=" + eps.length + " temp=" + temps);

  return {
    series: {
      title: d.nombre || d.titulo,
      overview: d.sinopsis,
      poster: img(d.img_frente),
      backdrop: img(d.img_fondo || d.img_frente),
      year: String(d["año"] || "").slice(0, 4) || undefined,
      rating: Number(d.votos) || undefined,
      genres: gen(d.genero),
    },
    episodes: eps.map((x, i) => {
      const n = Number(x.enum || x.e || (i + 1));
      return {
        id: saneado("e|" + p.id + "|" + t + "|" + n),
        ref: "e|" + p.id + "|" + t + "|" + n,
        season: t,
        number: n,
        title: x.titulo || x.title || ("Capítulo " + n),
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

// ---------- reproducción ----------

function armar(url, headers, dur, srv, alts) {
  const stream = { url, headers, label: srv };
  if (/\.m3u8(\?|$)/i.test(url)) stream.mime = HLS;
  if (dur > 60000) {
    stream.durationMs = dur;
    stream.skip = { endingStartMs: Math.max(15000, dur - 30000) };
  }
  if (alts && alts.length) stream.alternatives = alts.slice(0, 6);
  return stream;
}

const HDR_FUERA = ["host", "content-length", "connection", "accept-encoding", "range"];

function origen(u) {
  const m = /^(https?:\/\/[^\/?#]+)/i.exec(String(u || ""));
  return m ? m[1] : "";
}

function juntar(base, rel) {
  if (/^https?:/i.test(rel)) return rel;
  const o = origen(base);
  if (rel.charAt(0) === "/") return o + rel;
  const p = String(base).split("?")[0];
  return p.slice(0, p.lastIndexOf("/") + 1) + rel;
}

function consulta(u) {
  const s = String(u);
  const i = s.indexOf("?");
  return i < 0 ? "" : s.slice(i);
}

function cabecerasDe(media, embed) {
  const out = {};
  const src = (media && media.headers) || {};
  for (const k in src) {
    if (HDR_FUERA.indexOf(k.toLowerCase()) >= 0) continue;
    out[k] = src[k];
  }
  const bajo = Object.keys(out).map((k) => k.toLowerCase());
  if (bajo.indexOf("referer") < 0) out["Referer"] = embed;
  if (bajo.indexOf("origin") < 0) out["Origin"] = origen(embed);
  if (bajo.indexOf("accept") < 0) out["Accept"] = "*/*";
  if (bajo.indexOf("user-agent") < 0) out["User-Agent"] = UA;
  return out;
}

function galletas(pg) {
  const c = (pg && pg.cookies) || null;
  if (!c) return "";
  const ks = Object.keys(c);
  if (!ks.length) return "";
  return ks.map((k) => k + "=" + c[k]).join("; ");
}

async function manifiestoOk(url, headers) {
  try {
    const r = await kino.fetch(url, { headers });
    if (!r || !r.ok) { log("manifiesto " + (r && r.status)); return null; }
    const txt = await cuerpo(r);
    if (!txt || txt.indexOf("#EXTM3U") < 0) { log("manifiesto no hls"); return null; }
    return txt;
  } catch (e) { log("manifiesto err " + ((e && e.code) || e)); return null; }
}

function mejorVariante(txt, base) {
  const lineas = txt.split("\n");
  const q = consulta(base);
  let mejor = null, mejorBw = -1;
  for (let i = 0; i < lineas.length; i++) {
    if (lineas[i].indexOf("#EXT-X-STREAM-INF") !== 0) continue;
    const m = /BANDWIDTH=(\d+)/.exec(lineas[i]);
    const bw = m ? parseInt(m[1], 10) : 0;
    let j = i + 1;
    while (j < lineas.length && (!lineas[j].trim() || lineas[j].charAt(0) === "#")) j++;
    if (j >= lineas.length || bw <= mejorBw) continue;
    let hija = juntar(base, lineas[j].trim());
    if (q && hija.indexOf("?") < 0) hija += q;
    mejor = hija;
    mejorBw = bw;
  }
  return mejor;
}

async function capturar(u, ms) {
  const opciones = {
    timeoutMs: ms,
    headers: { Referer: SITIO + "tv/", Origin: "https://pelisjuanita.com" },
    match: "\\.m3u8|master\\.txt|videoplayback|/hls/",
    returnCookiesOnTimeout: true,
  };
  if (kino.browser.captureAll === true) {
    opciones.captureAll = true;
    opciones.alsoMatch = ["\\.m3u8", "\\.key", "/subs/"];
  }
  const pg = await kino.browser.capture(u, opciones);
  const media = (pg.media && pg.media[0]) ||
    (pg.requests && pg.requests.filter((r) => /\.m3u8|master\.txt|videoplayback|\/hls\//i.test(r.url))[0]) ||
    (pg.requests && pg.requests[0]);
  return { pg, media };
}

async function malos() {
  const c = await get("malos");
  if (!c) return {};
  try { return JSON.parse(c) || {}; } catch (e) { return {}; }
}

async function marcar(host, ok) {
  if (!host) return;
  const m = await malos();
  if (ok) delete m[host];
  else m[host] = (m[host] || 0) + 1;
  await set("malos", JSON.stringify(m));
}

async function ordenar(lista) {
  const m = await malos();
  const peso = (s) => {
    const u = String(s.url || s.link || "");
    let n = 50;
    for (let i = 0; i < PREF.length; i++) if (u.indexOf(PREF[i]) >= 0) { n = i; break; }
    if (s.vx) n = 20;
    if (/vimeus\.net/.test(u)) n = 90;
    if (/waaw\.to|netu/.test(u)) n = 80;
    if (/doodstream|dood\./.test(u)) n = 70;
    return n + (m[origen(u)] || 0) * 15;
  };
  return lista.slice().sort((a, b) => peso(a) - peso(b));
}

async function servidoresDeEpisodio(p) {
  const t = p.temp || "1";
  const j = await api("series.php?slug=" + enc(p.id) + "&t=" + t + "&e=" + p.ep);
  const d = j.episodio || j.datos || j;
  let lista = descifrar(j.servidores);
  if (!lista.length) lista = descifrar(d && d.servidores);
  log("ep srv=" + lista.length);
  return { datos: d, lista };
}

async function porCaptura(s, i) {
  const u = String(s.url || s.link || "");
  const h = origen(u);
  log("captura " + nombre(s, i));
  const { pg, media } = await capturar(u, T_CAPTURA);
  if (!media || !media.url) { await marcar(h, false); return null; }
  const headers = cabecerasDe(media, u);
  const ck = galletas(pg);
  if (ck) headers["Cookie"] = ck;
  if (pg && pg.userAgent) headers["User-Agent"] = pg.userAgent;
  const txt = await manifiestoOk(media.url, headers);
  if (!txt) { await marcar(h, false); return null; }
  let url = media.url;
  if (txt.indexOf("#EXT-X-STREAM-INF") >= 0) {
    const v = mejorVariante(txt, url);
    if (!v) return null;
    if (!await manifiestoOk(v, headers)) { await marcar(h, false); return null; }
    url = v;
  }
  await marcar(h, true);
  log("listo captura " + nombre(s, i));
  return { url, headers, label: nombre(s, i), i };
}

async function porHtml(s, i) {
  const u = String(s.url || s.link || "");
  if (!/^https?:/i.test(u)) return null;
  let html = "";
  try {
    const r = await kino.fetch(u, { headers: { "User-Agent": UA, Referer: VX_REF, Accept: "text/html,*/*" } });
    html = await cuerpo(r);
  } catch (e) { return null; }
  if (!html) return null;
  const m = /(https?:(?:\\?\/){2}[^"'\s\\]+?\.(?:m3u8|mp4)[^"'\s\\]*)/i.exec(html);
  if (!m) return null;
  const url = m[1].replace(/\\\//g, "/");
  const headers = { "User-Agent": UA, Referer: u, Origin: origen(u), Accept: "*/*" };
  const txt = await manifiestoOk(url, headers);
  if (!txt) return null;
  log("listo html " + nombre(s, i));
  return { url, headers, label: nombre(s, i), i };
}

function cacheOk(o, solo) {
  return o && o.url && Date.now() - o.t < T_CACHE && (solo == null || o.solo === solo);
}

async function leerCache(ck) {
  const c = await get(ck);
  if (!c) return null;
  try { return JSON.parse(c); } catch (e) { return null; }
}

async function guardarCache(ck, r, dur, alts, solo) {
  await set(ck, JSON.stringify({
    t: Date.now(), url: r.url, headers: r.headers, dur: dur || 0, label: r.label, alts: alts || null, solo: solo ?? null,
  }));
}

// Deja el enlace listo mientras el usuario está en la ficha.
async function precargar(refBase, datos, p) {
  const ck = "res:" + refBase;
  const o = await leerCache(ck);
  if (cacheOk(o, null)) return;

  const vx = await vaquexFuentes(datos, p).catch(() => []);
  for (const s of vx) {
    const r = await porHtml(s, 0).catch(() => null);
    if (!r) continue;
    await guardarCache(ck, r, 0, null, null);
    log("precarga " + r.label);
    return;
  }
}

// ---------- resolve ----------

export async function resolve(ref) {
  const partes = String(ref).split("~");
  const baseRef = partes[0];
  const solo = partes[1] != null ? Number(partes[1]) : null;
  const p = trocear(baseRef);
  if (!p.id) throw kino.error("not_found", "ref sin slug");

  const ck = "res:" + baseRef;
  const guardado = await leerCache(ck);
  if (cacheOk(guardado, solo)) {
    log("cache " + guardado.label);
    return armar(guardado.url, guardado.headers, guardado.dur, guardado.label, guardado.alts);
  }

  log("resolve " + p.tipo + " " + p.id + (solo != null ? " srv=" + solo : ""));

  // Vaquex arranca ya con el título del slug, sin esperar a la API.
  const vxPromesa = vaquexFuentes({ nombre: tituloDe(p.id) }, p).catch(() => []);

  let datos = null, lista = [];
  try {
    if (p.tipo === "e") {
      const r = await servidoresDeEpisodio(p);
      datos = r.datos;
      lista = r.lista;
    } else {
      const j = await api("movies.php?slug=" + enc(p.id));
      datos = j.datos || j;
      lista = descifrar(datos && datos.servidores);
    }
  } catch (e) { log("api fallo " + ((e && e.code) || e)); }
  log("srv=" + lista.length);

  if (!lista.length) {
    lista = (await vxPromesa).slice();
    log("srv vx=" + lista.length);
  }
  if (!lista.length) throw kino.error("unavailable", "sin servidores", {
    userMessage: "Este título no tiene servidores disponibles ahora mismo.",
  });

  const dur = Math.round(Number(datos && (datos.duracion || datos.runtime) || 0) * 60000);

  for (let i = 0; i < lista.length; i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (/\.(m3u8|mp4)(\?|$)/i.test(u)) {
      log("directo " + nombre(lista[i], i));
      const st = armar(u, { "User-Agent": UA }, dur, nombre(lista[i], i), null);
      await guardarCache(ck, { url: u, headers: st.headers, label: st.label }, dur, null, solo);
      return st;
    }
  }

  if (solo == null) lista = await ordenar(lista);
  const alts = lista.map((s, i) => ({ label: nombre(s, i), ref: baseRef + "~" + i })).slice(0, 8);

  let ganador = null;

  if (solo != null) {
    const s = lista[solo];
    if (!s) throw kino.error("unavailable", "servidor fuera de lista");
    ganador = (s.vx ? await porHtml(s, solo) : await porCaptura(s, solo)).catch(() => null);
    ganador = await ganador;
  } else {
    // Fase 1: solo extracción HTML, en paralelo. Sin navegador.
    for (let i = 0; i < Math.min(lista.length, 6); i++) {
      porHtml(lista[i], i).then((v) => { if (v && !ganador) ganador = v; }).catch(() => null);
    }
    vxPromesa.then((arr) => {
      for (const s of arr) {
        if (lista.indexOf(s) >= 0) continue;
        const idx = lista.length + 1 + arr.indexOf(s);
        porHtml(s, idx).then((v) => { if (v && !ganador) ganador = v; }).catch(() => null);
      }
    });

    const fin = Date.now() + T_ESPERA;
    while (!ganador && Date.now() < fin) await kino.sleep(150);

    // Fase 2: solo si nada salió, captura de navegador.
    if (!ganador) {
      for (let i = 0; i < Math.min(lista.length, 3) && !ganador; i++) {
        const s = lista[i];
        if (s.vx) continue;
        ganador = await porCaptura(s, i).catch(() => null);
      }
    }
  }

  if (!ganador) throw kino.error("unavailable", "sin enlace", {
    userMessage: "Los servidores de este título no dieron enlace; prueba otro momento.",
  });

  log("elegido " + ganador.label + " srv=" + ganador.i);
  const otras = alts.filter((a) => a.ref !== baseRef + "~" + ganador.i);
  const st = armar(ganador.url, ganador.headers, dur, ganador.label, otras);
  await guardarCache(ck, ganador, dur, otras, solo);
  return st;
}