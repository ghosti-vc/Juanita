const BASE = "https://pelisjuanita.com/tv/app/";
const IMG = "https://image.tmdb.org/t/p/w500";
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36";
const VER = "6";
const HLS = "application/vnd.apple.mpegurl";
const enc = encodeURIComponent;

// Servidores: AES-256-CBC, clave e IV fijos del bundle.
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

async function api(path) {
  const url = BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "app_version=" + VER;
  try {
    const r = await kino.fetch(url, { headers: { Accept: "application/json", "User-Agent": UA } });
    const t = await cuerpo(r);
    if (r.status === 200 && /^\s*[{\[]/.test(t)) return JSON.parse(t);
  } catch (e) {}
  const pg = await kino.browser.page(url, { waitFor: "\\{|\\[", timeoutMs: 15000 });
  const t = limpiar(pg.html);
  const a = t.search(/[{\[]/);
  const b = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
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

export async function home() {
  const j = await api("home.php");
  const rows = [];
  for (const s of j.sections || []) {
    const its = (s.data || []).map(item).filter(Boolean).slice(0, 30);
    if (its.length) rows.push({ id: "r" + rows.length, title: s.categoria || "Destacados", genre: its[0].kind === "series" ? "series" : "peliculas", items: its });
    if (rows.length >= 20) break;
  }
  if (!rows.length) throw kino.error("unavailable", "sin catálogo", {
    userMessage: "Pelisjuanita no responde ahora mismo; vuelve a intentarlo en un momento.",
  });
  return rows;
}

export async function search(query) {
  const q = String((query && query.q) || (typeof query === "string" ? query : "") || "").trim();
  if (!q) return [];
  const j = await api("buscar.php?q=" + enc(q) + "&pagina=1");
  return (j.datos || []).map(item).filter(Boolean).slice(0, 100);
}

export async function episodes(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");
  const j = await api("series.php?slug=" + enc(p.id));
  const d = j.episodio || j.datos || j.serie || j;
  const temps = Math.max(1, parseInt(d.temporadas ?? d.temp ?? "1", 10) || 1);
  const t = Math.min(Math.max(1, Number(p.temp) || 1), Math.min(temps, 60));
  const e = await api("series.php?slug=" + enc(p.id) + "&t=" + t);
  const eps = Array.isArray(e.episodios) ? e.episodios : Array.isArray(e.datos) ? e.datos : [];
  try { kino.log("eps t=" + t + " n=" + eps.length); } catch (x) {}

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

function armar(url, mime, headers, dur, srv) {
  const stream = { url, mime: mime || (/(\.m3u8)(\?|$)/i.test(url) ? HLS : undefined), headers, label: srv };
  if (stream.mime === undefined) delete stream.mime;
  if (dur > 60000) {
    stream.durationMs = dur;
    stream.skip = { endingStartMs: Math.max(15000, dur - 30000) };
  }
  return stream;
}

export async function resolve(ref) {
  const p = trocear(ref);
  if (!p.id) throw kino.error("not_found", "ref sin slug");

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
  try { kino.log("srv=" + lista.length); } catch (x) {}
  if (!lista.length) throw kino.error("unavailable", "sin servidores", {
    userMessage: "Este título no tiene servidores disponibles ahora mismo.",
  });

  const dur = Math.round(Number(datos && datos.duracion || 0) * 60000);

  for (let i = 0; i < lista.length; i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (/\.(m3u8|mp4)(\?|$)/i.test(u)) {
      try { kino.log("directo " + nombre(lista[i], i)); } catch (x) {}
      return armar(u, null, { "User-Agent": UA }, dur, nombre(lista[i], i));
    }
  }

  let ultimo = null;
  for (let i = 0; i < Math.min(lista.length, 3); i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (!u) continue;
    try {
      const pg = await kino.browser.capture(u, { timeoutMs: 22000 });
      const m = (pg.media || []).find((x) => /\.(m3u8|mp4)(\?|$)/i.test(String(x.url || "")));
      if (m && m.url) {
        try { kino.log("captura " + nombre(lista[i], i)); } catch (x) {}
        return armar(m.url, null, m.headers || { "User-Agent": UA }, dur, nombre(lista[i], i));
      }
    } catch (e) {
      ultimo = e;
      try { kino.log("captura fallo " + ((e && e.code) || e)); } catch (x) {}
      if (e && (e.code === "busy" || e.code === "blocked")) break;
    }
  }
  throw kino.error("unavailable", (ultimo && ultimo.code) || "sin enlace", {
    userMessage: "Los servidores de este título no dieron enlace; prueba otro momento.",
  });
}