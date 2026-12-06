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

const get = async (k) => { try { return await kino.storage.get(k); } catch (e) { return null; } };
const set = async (k, v) => { try { await kino.storage.set(k, v); } catch (e) {} };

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

function token() {
  const m = Math.floor(Date.now() / 60000);
  const base = CERT + ":" + PKG + "::" + SEED + ":" + m;
  return kino.crypto.hash("sha256", base) + "." + m;
}

const urlDe = (path) =>
  BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "app_version=" + VER + "&pj_token=" + enc(token());

async function sembrar(forzar) {
  const c = await get("seed");
  if (!forzar && c) {
    try {
      const o = JSON.parse(c);
      if (o && o.v && Date.now() - o.t < 600000) { SEED = o.v; return; }
    } catch (e) {}
  }
  try {
    const r = await kino.fetch(BASE + "version.php", { headers: { "User-Agent": UA } });
    const j = JSON.parse(await cuerpo(r));
    if (j && j.sec_seed) {
      SEED = String(j.sec_seed);
      await set("seed", JSON.stringify({ v: SEED, t: Date.now() }));
    }
  } catch (e) {}
}

async function soloFetch(path, reintento = true) {
  const r = await kino.fetch(urlDe(path), { headers: cabeceras() });
  const t = await cuerpo(r);
  const corto = path.split("?")[0];
  if (r.status === 403 && reintento && /no autorizado/i.test(t)) {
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

async function api(path, marca) {
  try { return await soloFetch(path); } catch (e) {
    if (e && e.code !== "blocked" && e.code !== "unavailable") throw e;
  }
  const url = urlDe(path);
  const w = marca + "|error";
  let pg = await kino.browser.page(url, { waitFor: w, timeoutMs: 14000 });
  let t = limpiar(pg.html);
  if (CF.test(t)) {
    pg = await kino.browser.page(url, { waitFor: w, timeoutMs: 18000 });
    t = limpiar(pg.html);
  }
  const a = t.search(/[{\[]/);
  const b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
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

const SERIE = /serie|anime|dorama|novela|temporada/i;

function item(x) {
  if (!x || !x.slug) return null;
  const tipo = String(x.tipo || "").toUpperCase();
  if (tipo === "TV" || tipo === "LIVE") return null;
  const serie = SERIE.test(tipo) || Number(x.temporadas) > 0;
  const ref = (serie ? "s|" : "p|") + x.slug;
  const foto = x.img_frente || x.imagen || x.poster || x.img_poster || x.portada || x.cover;
  return {
    id: saneado(ref),
    ref,
    title: x.titulo || x.nombre || "Título",
    kind: serie ? "series" : "movie",
    year: String(x.fecha_estreno || x.anio || "").slice(0, 4) || undefined,
    poster: img(foto),
    backdrop: img(x.img_fondo || foto),
    rating: Number(x.votos) || undefined,
    quality: String(x.calidad || "").trim() || undefined,
    overview: x.sinopsis || undefined,
    genres: gen(x.genero),
  };
}

export async function home() {
  await sembrar(false);
  const j = await soloFetch("home.php");
  const rows = [];
  for (const s of j.sections || []) {
    const its = (s.data || []).map(item).filter(Boolean).slice(0, 30);
    if (its.length) rows.push({ id: "r" + rows.length, title: s.categoria || "Destacados", genre: its[0].kind === "series" ? "series" : "peliculas", items: its });
    if (rows.length >= 20) break;
  }
  try {
    const todos = (j.sections || []).reduce((a, sec) => a.concat(sec.data || []), []);
    const tipos = {};
    let sinFoto = 0, sinSlug = 0;
    todos.forEach((x) => {
      if (!x || !x.slug) { sinSlug++; return; }
      const t = String(x.tipo || "?").toUpperCase();
      tipos[t] = (tipos[t] || 0) + 1;
      if (!(x.img_frente || x.imagen || x.poster || x.img_poster || x.portada || x.cover)) sinFoto++;
    });
    log("home tipos=" + JSON.stringify(tipos) + " sinFoto=" + sinFoto + " sinSlug=" + sinSlug);
  } catch (e) {}
  log("home filas=" + rows.length);
  if (!rows.length) throw kino.error("unavailable", "sin catálogo", {
    userMessage: "Pelisjuanita no devolvió catálogo; vuelve a intentarlo en un momento.",
  });
  return rows;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  await sembrar(false);
  const j = await api("buscar.php?q=" + enc(q) + "&pagina=1", "datos");
  const its = (j.datos || []).map(item).filter(Boolean).slice(0, 100);
  log("buscar n=" + its.length);
  return its;
}

export async function episodes(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  await sembrar(false);
  const j = await api("series.php?slug=" + enc(p.id), "temporadas");
  const d = j.episodio || j.datos || j.serie || j;
  const temps = Math.max(1, parseInt(d.temporadas ?? d.temp ?? "1", 10) || 1);
  const t = Math.min(Math.max(1, Number(p.temp) || 1), Math.min(temps, 60));
  const e = await api("series.php?slug=" + enc(p.id) + "&t=" + t, "episodios");
  const eps = Array.isArray(e.episodios) ? e.episodios : Array.isArray(e.datos) ? e.datos : [];
  log("eps n=" + eps.length + " t=" + t);

  return {
    series: {
      title: d.nombre || d.titulo,
      overview: d.sinopsis,
      poster: img(d.img_frente),
      backdrop: img(d.img_fondo || d.img_frente),
      year: (d.fecha_estreno || d["año"] || "").slice(0, 4) || undefined,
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

const BUENOS = /voe\.sx|dr0pstream|superplayer|vibuxer|streamhg/i;
const MALOS = /fortamomar\.workers\.dev|vsembed|vimeus/i;
const HORAS = 12 * 3600 * 1000;

async function fallos() {
  try {
    const o = JSON.parse((await get("hostsmal")) || "{}");
    const out = {};
    Object.keys(o).forEach((h) => { const v = (o[h] || []).filter((t) => Date.now() - t < HORAS); if (v.length) out[h] = v; });
    return out;
  } catch (e) { return {}; }
}

async function anotarFallo(host) {
  const o = await fallos();
  o[host] = (o[host] || []).concat(Date.now()).slice(-5);
  await set("hostsmal", JSON.stringify(o));
}

const HDR_FUERA = /^(host|content-length|connection|accept-encoding|range|content-type|access-control-|sec-|upgrade-insecure|origin-agent|x-requested)/i;

function origen(u) {
  const m = /^(https?:\/\/[^\/?#]+)/i.exec(String(u || ""));
  return m ? m[1] : "";
}

function juntar(base, rel) {
  if (/^https?:/i.test(rel)) return rel;
  const o = origen(base);
  if (rel.charAt(0) === "/") return o + rel;
  const q = String(base).split("?")[0];
  return q.slice(0, q.lastIndexOf("/") + 1) + rel;
}

function consulta(u) {
  const t = String(u);
  const i = t.indexOf("?");
  return i < 0 ? "" : t.slice(i);
}

function cabecerasDe(media, embed) {
  const out = {};
  const src = (media && media.headers) || {};
  const quita = [];
  for (const k in src) {
    if (HDR_FUERA.test(k)) { quita.push(k); continue; }
    out[k] = src[k];
  }
  if (quita.length) log("cabeceras quitadas " + quita.join(","));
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

async function mirar(url, headers) {
  const completo = /\.m3u8|master\.txt/i.test(url);
  try {
    const h = completo ? headers : Object.assign({}, headers, { Range: "bytes=0-2047" });
    const r = await kino.fetch(url, { headers: h });
    const st = (r && r.status) || 0;
    const txt = completo && st >= 200 && st < 400 ? await cuerpo(r) : "";
    log("prueba " + (origen(url).replace(/^https?:\/\//, "")) + "=" + st);
    return { ok: st >= 200 && st < 400, txt };
  } catch (e) {
    log("prueba fallo " + ((e && e.code) || e));
    return { ok: true, txt: "" };
  }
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

async function capturar(u) {
  const opciones = {
    timeoutMs: 14000,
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
  await sembrar(false);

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

  const dur = Math.round(Number(datos && (datos.duracion || datos.runtime) || 0) * 60000);

  for (let i = 0; i < lista.length; i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (/\.(m3u8|mp4)(\?|$)/i.test(u)) {
      log("directo " + nombre(lista[i], i));
      return armar(u, { "User-Agent": UA }, dur, nombre(lista[i], i));
    }
  }

  let ultimo = null;
  let respaldo = null;
  const t0 = Date.now();
  const malos = await fallos();
  const hostDe = (x) => String(x.url || x.link || "").split("/")[2] || "";
  const puntos = (x) => (BUENOS.test(hostDe(x)) ? 0 : MALOS.test(hostDe(x)) ? 4 : 2) + Math.min(3, (malos[hostDe(x)] || []).length);
  const orden = lista.map((x, i) => i).filter((i) => hostDe(lista[i])).sort((a, b) => puntos(lista[a]) - puntos(lista[b]) || a - b).slice(0, 6);
  log("orden " + orden.map((i) => hostDe(lista[i])).join(" > "));
  for (const i of orden) {
    if (Date.now() - t0 > 40000) break;
    const u = String(lista[i].url || lista[i].link || "");
    if (!u) continue;
    const host = u.split("/")[2] || "";
    try {
      log("captura " + nombre(lista[i], i) + " " + host);
      const { pg, media } = await capturar(u);
      if (!media || !media.url) { log("sin media"); await anotarFallo(host); continue; }

      const headers = cabecerasDe(media, u);
      const ck = galletas(pg);
      if (ck) { headers["Cookie"] = ck; log("cookies " + Object.keys(pg.cookies || {}).length); }
      if (pg && pg.userAgent) headers["User-Agent"] = pg.userAgent;
      log("media " + origen(media.url).replace(/^https?:\/\//, "") + " hdr=" + Object.keys(headers).join(","));

      let url = media.url;
      const sale = armar(url, headers, dur, nombre(lista[i], i));
      if (!respaldo) respaldo = sale;
      if (/\.mp4(\?|$)/i.test(url)) return sale;

      const m1 = await mirar(url, headers);
      if (!m1.ok) { log("servidor descartado " + nombre(lista[i], i)); await anotarFallo(host); continue; }
      if (m1.txt.indexOf("#EXT-X-STREAM-INF") >= 0) {
        const v = mejorVariante(m1.txt, url);
        if (v) {
          const m2 = await mirar(v, headers);
          if (!m2.ok) { log("variante bloqueada, sigo"); await anotarFallo(host); continue; }
          if (consulta(url)) url = v;
        }
      }
      return armar(url, headers, dur, nombre(lista[i], i));
    } catch (e) {
      ultimo = e;
      log("captura fallo " + ((e && e.code) || e));
      if (e && e.code === "busy") break;
      await anotarFallo(host);
    }
  }
  if (respaldo) return respaldo;
  throw kino.error("unavailable", (ultimo && ultimo.code) || "sin enlace", {
    userMessage: "Los servidores de este título no dieron enlace; prueba otro momento.",
  });
}