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
  if (r && typeof r.text === "string") return