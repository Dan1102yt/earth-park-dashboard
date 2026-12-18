import '@testing-library/jest-dom';

// Node 25+ trae un localStorage propio que, sin --localstorage-file, queda vacío y tapa el de jsdom.
// Si no sirve, ponemos uno en memoria para que las pruebas corran igual en cualquier versión de Node.
for (const nombre of ['localStorage', 'sessionStorage']) {
  let sirve = false;
  try { sirve = typeof globalThis[nombre]?.clear === 'function'; } catch { /* getter que falla */ }
  if (sirve) continue;
  const datos = new Map();
  const almacen = {
    getItem: (k) => (datos.has(String(k)) ? datos.get(String(k)) : null),
    setItem: (k, v) => { datos.set(String(k), String(v)); },
    removeItem: (k) => { datos.delete(String(k)); },
    clear: () => { datos.clear(); },
    key: (i) => [...datos.keys()][i] ?? null,
    get length() { return datos.size; },
  };
  Object.defineProperty(globalThis, nombre, { value: almacen, configurable: true, writable: true });
}
