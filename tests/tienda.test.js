import { describe, it, expect } from "vitest";
import { totalCarrito, vueltoEfectivo, utilidadVenta, resumenVentas, agregarAlCarrito, aplicarPrecios, faltaPrecio } from "../src/modulos/tienda/calculoTienda";

describe("caja de la tienda", () => {
  it("suma el carrito (2 pocillos a 18k + arete 10k)", () => {
    expect(totalCarrito([{ precio: 18000, cantidad: 2 }, { precio: 10000, cantidad: 1 }])).toBe(46000);
  });
  it("vuelto: arete 10k con billete de 100k", () => {
    expect(vueltoEfectivo(10000, 100000)).toBe(90000);
    expect(vueltoEfectivo(45000, 50000)).toBe(5000);
  });
  it("vuelto es null si no alcanza o está vacío", () => {
    expect(vueltoEfectivo(45000, 20000)).toBeNull();
    expect(vueltoEfectivo(45000, "")).toBeNull();
  });
  it("utilidad solo si todos tienen costo", () => {
    expect(utilidadVenta([{ precio: 45000, costo: 32000, cantidad: 1 }])).toBe(13000);
    expect(utilidadVenta([{ precio: 2000, costo: null, cantidad: 3 }])).toBeNull();
  });
  it("resumen por método", () => {
    const r = resumenVentas([
      { total: 10000, metodo_pago: "efectivo", items: [{ precio: 10000, costo: 7000, cantidad: 1 }] },
      { total: 36000, metodo_pago: "llave", items: [{ precio: 18000, costo: null, cantidad: 2 }] },
    ]);
    expect(r.total).toBe(46000);
    expect(r.porMetodo.llave).toBe(36000);
    expect(r.utilidad).toBe(3000);
    expect(r.sinCosto).toBe(1);
  });
  it("pieza única: se registra sin precio y se le pone después", () => {
    const venta = { recibido: 100000, items: [{ nombre: "Pintura en cerámica", producto_id: null, precio: null, costo: null, cantidad: 1 }] };
    expect(faltaPrecio(venta.items)).toBe(true);
    expect(aplicarPrecios(venta, venta.items)).toMatchObject({ total: 0, recibido: 100000, vuelto: null });
    expect(utilidadVenta([{ precio: null, costo: 5000, cantidad: 1 }])).toBeNull();
    const conPrecio = [{ ...venta.items[0], precio: 80000, costo: 50000 }];
    expect(aplicarPrecios(venta, conPrecio)).toMatchObject({ total: 80000, recibido: 100000, vuelto: 20000 });
    expect(utilidadVenta(conPrecio)).toBe(30000);
    // Si el total supera lo anotado como recibido, ese dato ya no sirve
    expect(aplicarPrecios({ recibido: 50000 }, conPrecio)).toMatchObject({ recibido: null, vuelto: null });
    expect(aplicarPrecios({ recibido: null }, conPrecio)).toMatchObject({ total: 80000, recibido: null, vuelto: null });
  });
  it("agregar el mismo producto suma cantidad", () => {
    const a = agregarAlCarrito([], { clave: "x", precio: 2000 });
    expect(agregarAlCarrito(a, { clave: "x", precio: 2000 })[0].cantidad).toBe(2);
  });
});
