let ultimo = null;
  for (let i = 0; i < Math.min(lista.length, 4); i++) {
    const u = String(lista[i].url || lista[i].link || "");
    if (!u) continue;
    try {
      log("captura " + nombre(lista[i], i) + " " + (u.split("/")[2] || ""));
      const pg = await kino.browser.capture(u, { timeoutMs: 22000 });
      const m = (pg.media || []).find((x) => /\.(m3u8|mp4)(\?|$)/i.test(String(x.url || "")));
      if (m && m.url) return armar(m.url, m.headers || { "User-Agent": UA }, dur, nombre(lista[i], i));
      log("captura sin media");
    } catch (e) {
      ultimo = e;
      log("captura fallo " + ((e && e.code) || e));
      if (e && e.code === "busy") break;
    }
  }