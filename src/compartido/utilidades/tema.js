// Modo claro / oscuro. Se guarda en este equipo (localStorage). La primera vez abre en claro.
// index.html aplica el tema antes de que cargue React (sin parpadeo); aquí se cambia desde el menú.
export const CLAVE_TEMA = "ep_tema";
export const COLOR_BARRA = { claro: "#f6f3ea", oscuro: "#071a07" };

export function temaGuardado() {
  try {
    return localStorage.getItem(CLAVE_TEMA) === "oscuro" ? "oscuro" : "claro";
  } catch {
    return "claro";
  }
}

export const temaActual = () => (typeof document !== "undefined" && document.documentElement.dataset.tema) || temaGuardado();

export function ponerTema(tema) {
  const t = tema === "oscuro" ? "oscuro" : "claro";
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLOR_BARRA[t]);
  try { localStorage.setItem(CLAVE_TEMA, t); } catch { /* sin almacenamiento: dura hasta recargar */ }
  return t;
}
