const BASE = "https://pelisjuanita.com/tv/app/";
const SITIO = "https://pelisjuanita.com/";
const IMG = "https://image.tmdb.org/t/p/w500";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36";
const VER = "9";
const HLS = "application/vnd.apple.mpegurl";
const enc = encodeURIComponent;

// Firma de la API: sha256(cert:paquete:ruta:semilla:minuto) + "." + minuto
const CERT = "9381e4d77c1d42a3d02472331249bed8e76a8df6af7082214ea8fcfc30aa653d";
const PKG = "com.pelisjuanita.app";
let SEED = "pj_seed_ncuJEqlQ2784Z4hxGw0X";
let seedT = 0;

// Servidores: AES-256-CBC, clave e IV fijos del bundle.
const CLAVE = "TuClaveSecretaSuperSeguraParaSer";
const IV = "1234567890123456";

const GEN = {
  accion: "accion", "acción": "accion", comedia: "comedia", drama: "drama", terror: "terror",
  suspenso: "suspense", suspense: "suspense", romance: "romance", animacion: "animacion",
  "animación": "animacion", documental: "documental", familia: "familia", misterio: "misterio",
  musica: "musica", "música": "musica", western: "western", guerra: "guerra", crimen: "crimen",
};

function log(m) { try { kino.log(m); } catch (x) {} }

// El cuerpo de kino.fetch es una función en este Kino; se lee siempre así.
async function cuerpo(r) {
  if (!r) return "";
  try {
    if (typeof r.text === "function") return String(await r.text());
    if (typeof r.text === "string") return r.text;
  } catch (e) {}
  return "";
}

const TTL = 600000;
async function cacheGet(k) {
  try { const r = await kino.storage.get(k); if (r && r.v && Date.now() - r.t < TTL) return r.v; } catch (e) {}
  return null;
}
async function cacheSet(k, v) { try { await kino.storage.set(k, { t: Date.now(), v }); } catch (e) {} }

async function refrescar(forzar) {
  if (!forzar && Date.now() - seedT < TTL) return SEED;
  try {
    const r = await kino.fetch(BASE + "version.php?app_version=" + VER, {
      headers: { "User-Agent": UA, "Accept": "application/json" },
    });
    if (r && r.ok) {
      const t = await cuerpo(r);
      const j = JSON.parse(t);
      if (j && j.sec_seed) { SEED = String(j.sec_seed); seedT = Date.now(); log("semilla " + SEED); }
    }
  } catch (e) { log("semilla fallo " + ((e && e.code) || e)); }
  return SEED;
}

function token(ruta) {
  const min = String(Math.floor(Date.now() / 60000));
  const base = CERT + ":" + PKG + ":" + ruta + ":" + SEED + ":" + min;
  return kino.crypto.hash("sha256", base) + "." + min;
}

async function api(path) {
  const url = BASE + path;
  const clave = "c:" + path;
  const hit = await cacheGet(clave);
  if (hit) return hit;

  await refrescar(false);

  const formas = [path, url, path.split("?")[0]];
  let ultimo = null;
  for (let i = 0; i < formas.length; i++) {
    const u = url + (url.indexOf("?") >= 0 ? "&" : "?") + "app_version=" + VER +
      "&pj_token=" + enc(token(formas[i]));
    let r = null;
    try {
      r = await kino.fetch(u, {
        headers: { "User-Agent": UA, "Accept": "application/json", "Referer": SITIO },
      });
    } catch (e) { ultimo = e; continue; }

    const t = await cuerpo(r);
    if (r && r.ok && t) {
      let j = null;
      try { j = JSON.parse(t); } catch (e) { ultimo = kino.error("unavailable", "json"); continue; }
      if (j && j.error) { ultimo = kino.error("unavailable", String(j.message || "error")); continue; }
      await cacheSet(clave, j);
      return j;
    }
    ultimo = kino.error("unavailable", "http " + (r && r.status));
    if (!r || r.status !== 403) break;
    await refrescar(true);
  }
  throw ultimo || kino.error("unavailable", "sin respuesta");
}

function pick(o) {
  for (let i = 1; i < arguments.length; i++) {
    const k = arguments[i];
    if (o && o[k] != null && o[k] !== "") return o[k];
  }
  return null;
}

function toArr(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== "object") return [];
  const ks = ["items", "datos", "resultados", "peliculas", "series", "episodios", "data"];
  for (let i = 0; i < ks.length; i++) if (Array.isArray(v[ks[i]])) return v[ks[i]];
  for (const k in v) if (Array.isArray(v[k]) && v[k].length && typeof v[k][0] === "object") return v[k];
  return [];
}

function absoluta(p) {
  const s = String(p || "");
  if (!s) return undefined;
  return /^https?:/.test(s) ? s : IMG + (s.charAt(0) === "/" ? s : "/" + s);
}

function trocear(ref) {
  const s = String(ref || "");
  if (s.indexOf("|") >= 0) {
    const p = s.split("|");
    return { tipo: p[0], id: p[1], temp: p[2], ep: p[3] };
  }
  return { tipo: s.charAt(0), id: s.slice(2), temp: undefined, ep: undefined };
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

function item(x, tipo) {
  if (!x || typeof x !== "object") return null;
  const slug = String(pick(x, "slug", "id") || "");
  const titulo = pick(x, "titulo", "title", "nombre");
  if (!slug || !titulo) return null;
  const esSerie = tipo === "series" ||
    String(pick(x, "tipo", "type") || "").toLowerCase().indexOf("serie") >= 0;
  const ref = (esSerie ? "s|" : "p|") + slug;
  const anio = parseInt(pick(x, "anio", "year") || "", 10);
  return {
    id: ref.replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 120),
    ref,
    kind: esSerie ? "series" : "movie",
    title: String(titulo),
    poster: absoluta(pick(x, "poster", "imagen", "img", "portada")),
    year: Number.isFinite(anio) ? anio : undefined,
  };
}

export async function home() {
  const filas = [];
  const fuentes = [
    ["movies.php?orden=recientes&pagina=1", "Películas recientes", "peliculas"],
    ["series.php?orden=recientes&pagina=1", "Series recientes", "series"],
    ["movies.php?orden=populares&pagina=1", "Populares", "peliculas"],
  ];
  for (let i = 0; i < fuentes.length; i++) {
    const f = fuentes[i];
    try {
      const j = await api(f[0]);
      const items = toArr(j).map((x) => item(x, f[2])).filter(Boolean);
      log("fila " + f[2] + " n=" + items.length);
      if (items.length) filas.push({ title: f[1], genre: f[2], items });
    } catch (e) { log("fila fallo " + ((e && e.code) || e)); }
  }
  if (!filas.length) throw kino.error("unavailable", "home vacio", {
    userMessage: "El catálogo no respondió; vuelve a intentarlo en un minuto.",
  });
  return filas;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  const j = await api("buscar.php?q=" + enc(q));
  const items = toArr(j).map((x) =>
    item(x, String(pick(x, "tipo", "type") || "").toLowerCase().indexOf("serie") >= 0 ? "series" : "peliculas")
  ).filter(Boolean);
  log("buscar " + q + " n=" + items.length);
  return items.slice(0, 100);
}

export async function details(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  const j = await api("buscar.php?q=" + enc(String(p.id).replace(/-/g, " ")));
  const lista = toArr(j);
  const o = lista.filter((x) => String(pick(x, "slug", "id") || "") === p.id)[0] || lista[0];
  if (!o) throw kino.error("not_found", "sin ficha");

  const base = item(o, p.tipo === "s" ? "series" : "peliculas") ||
    { id: ref, ref, kind: p.tipo === "s" ? "series" : "movie", title: String(p.id) };
  const out = Object.assign({}, base);
  out.plot = pick(o, "sinopsis", "descripcion", "overview") || undefined;
  out.backdrop = absoluta(pick(o, "backdrop", "fondo", "banner"));
  const cast = pick(o, "reparto", "cast");
  if (cast) out.cast = toArr(cast).map(String).slice(0, 12);
  const gen = pick(o, "generos", "genero", "genres");
  if (gen) out.genres = toArr(gen).map((g) => GEN[String(g).toLowerCase()]).filter(Boolean).slice(0, 5);

  if (out.kind === "series") {
    const temps = parseInt(pick(o, "temporadas", "temporada") || "1", 10) || 1;
    out.seasons = Array.from({ length: Math.min(temps, 60) }, (_, i) => ({
      id: "s" + (i + 1),
      ref: "s|" + p.id + "|" + (i + 1),
      title: "Temporada " + (i + 1),
      number: i + 1,
      current: i + 1 === 1,
    }));
  }
  return out;
}

export async function episodes(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  const t = parseInt(p.temp || "1", 10) || 1;
  const j = await api("series.php?slug=" + enc(p.id) + "&t=" + t);
  const caps = toArr(j).filter((x) => pick(x, "episodio", "episode", "numero", "e") != null);
  const dur = Number(pick(j, "duracion") || 0);
  log("eps n=" + caps.length + " t=" + t);
  return {
    season: { number: t, title: "Temporada " + t, ref: "s|" + p.id + "|" + t },
    episodes: caps.map((c, i) => {
      const n = parseInt(pick(c, "episodio", "episode", "numero", "e") || (i + 1), 10) || i + 1;
      return {
        id: ("e-" + p.id + "-" + t + "-" + n).slice(0, 120),
        ref: "e|" + p.id + "|" + t + "|" + n,
        title: String(pick(c, "titulo", "title") || ("Episodio " + n)),
        number: n,
        season: t,
        durationMs: dur > 0 ? Math.round(dur * 60000) : undefined,
      };
    }),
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

// Cabeceras reales de la captura, sin las que Kino pone solo.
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

export async function resolve(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  log("resolve " + p.tipo + " " + p.id);

  let datos = null, lista = [];
  if (p.tipo === "e") {
    const j = await api("series.php?slug=" + enc(p.id) + "&t=" + p.temp + "&e=" + p.ep);
    datos = j;
    lista = descifrar(j && j.servidores);
  } else {
    const j = await api("movies.php?slug=" + enc(p.id));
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
  for (let i = 0; i < Math.min(lista.length, 4); i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (!u) continue;
    try {
      log("captura " + nombre(lista[i], i) + " " + origen(u).replace(/^https?:\/\//, ""));
      const pg = await kino.browser.capture(u, { timeoutMs: 22000 });
      const media = (pg.media || [])[0];
      if (!media || !media.url) { log("sin media"); continue; }

      const headers = cabecerasDe(media, u);
      log("media " + origen(media.url).replace(/^https?:\/\//, "") + " hdr=" + Object.keys(headers).join(","));

      let url = media.url;
      const txt = await manifiestoOk(url, headers);
      if (!txt) { log("manifiesto bloqueado, sigo"); continue; }

      if (txt.indexOf("#EXT-X-STREAM-INF") >= 0) {
        const v = mejorVariante(txt, url);
        if (v && await manifiestoOk(v, headers)) url = v;
        else if (v) { log("variante bloqueada, sigo"); continue; }
        else log("sin variante");
      }
      return armar(url, headers, dur, nombre(lista[i], i));
    } catch (e) {
      ultimo = e;
      log("captura fallo " + ((e && e.code) || e));
      if (e && e.code === "busy") break;
    }
  }
  throw kino.error("unavailable", (ultimo && ultimo.code) || "sin enlace", {
    userMessage: "Los servidores de este título no dieron enlace; prueba otro momento.",
  });
}