import { describe, expect, it } from "vitest";
import {
  agruparModelos,
  ajustarModelos,
  estaAgotado,
  getModelo,
  modelosAgotados,
  modelosAParam,
  modelosDeMetadata,
  modelosDesdeParam,
  nombreModelo,
  textoModelos,
} from "@/lib/modelos";
import { ESTADO_INICIAL, cartReducer, totalesDeEstado, type CartState } from "@/lib/cart";
import { modelosDelPedido, pedidoDesdeParams, totalesCheckout } from "@/lib/checkout";
import { MODELO_POR_DEFECTO, PRODUCTO_MODELOS } from "@/lib/content";

/**
 * Modelos (colores) de la pulsera: cómo se ajusta la elección al cambiar de
 * pack, cómo viaja por carrito y checkout, y cómo se lee del pedido guardado.
 * Los escenarios A–E son los de la especificación.
 */

describe("catálogo", () => {
  it("tiene los seis modelos, con Negro primero", () => {
    expect(PRODUCTO_MODELOS.map((m) => m.nombre)).toEqual([
      "Negro",
      "Azul",
      "Verde",
      "Gris",
      "Rosa",
      "Floral",
    ]);
  });

  it("un id desconocido cae al modelo por defecto (Azul) para mostrar una foto, pero no para nombrarlo", () => {
    expect(getModelo("violeta").id).toBe("azul");
    expect(nombreModelo("violeta")).toBe("Violeta");
    expect(nombreModelo("azul")).toBe("Azul");
  });
});

describe("ajustarModelos — cambio de cantidad", () => {
  it("por defecto todas las pulseras nacen en Azul (Negro está agotado)", () => {
    expect(ajustarModelos([], 3)).toEqual(["azul", "azul", "azul"]);
  });

  it("caso D: de 2 a 3 conserva las dos y agrega Azul", () => {
    expect(ajustarModelos(["verde", "floral"], 3)).toEqual(["verde", "floral", "azul"]);
  });

  it("caso E: de 3 a 2 quita solo la tercera", () => {
    expect(ajustarModelos(["azul", "floral", "rosa"], 2)).toEqual(["azul", "floral"]);
  });

  it("un id inválido en una posición vuelve a Azul sin mover las demás", () => {
    expect(ajustarModelos(["verde", "violeta", 3, "rosa"], 4)).toEqual([
      "verde",
      "azul",
      "azul",
      "rosa",
    ]);
  });

  it("tolera null, undefined y no-arrays", () => {
    expect(ajustarModelos(null, 1)).toEqual(["azul"]);
    expect(ajustarModelos(undefined, 2)).toEqual(["azul", "azul"]);
    expect(ajustarModelos("verde" as unknown as string[], 1)).toEqual(["azul"]);
  });
});

describe("modelo agotado (Negro)", () => {
  it("Negro está agotado y el resto tiene stock", () => {
    expect(estaAgotado("negro")).toBe(true);
    for (const id of ["azul", "verde", "gris", "rosa", "floral"]) {
      expect(estaAgotado(id)).toBe(false);
    }
    expect(estaAgotado("violeta")).toBe(false);
    expect(estaAgotado(null)).toBe(false);
  });

  it("sigue en el catálogo, con su foto, y el modelo por defecto no está agotado", () => {
    const negro = PRODUCTO_MODELOS.find((m) => m.id === "negro")!;
    expect(negro.agotado).toBe(true);
    expect(negro.src).toBe("/img/variants/grit-negro.webp");
    expect(estaAgotado(MODELO_POR_DEFECTO)).toBe(false);
  });

  it("modelosAgotados detecta Negro en el pack o en la extra, sin repetir", () => {
    expect(modelosAgotados(["azul", "rosa", null]).length).toBe(0);
    expect(modelosAgotados(["negro", "azul", "negro"]).map((m) => m.nombre)).toEqual(["Negro"]);
    expect(modelosAgotados(["azul", "negro"]).map((m) => m.id)).toEqual(["negro"]);
  });
});

describe("texto compacto", () => {
  it("Negro · Azul · Floral", () => {
    expect(textoModelos(["negro", "azul", "floral"])).toBe("Negro · Azul · Floral");
  });
});

/* ------------------------------------------------------------------ */

const conPack = (over: Partial<CartState> = {}): CartState => ({ ...ESTADO_INICIAL, ...over });

describe("carrito — los modelos viajan con el pack", () => {
  it("caso C: agregar el pack de 3 con Verde, Rosa, Azul", () => {
    const s = cartReducer(ESTADO_INICIAL, {
      type: "agregarBundle",
      id: "3",
      modelos: ["verde", "rosa", "azul"],
    });
    expect(s.packId).toBe("3");
    expect(s.modelos).toEqual(["verde", "rosa", "azul"]);
  });

  it("sin modelos (llamada vieja) completa en Azul", () => {
    const s = cartReducer(ESTADO_INICIAL, { type: "agregarBundle", id: "2" });
    expect(s.modelos).toEqual(["azul", "azul"]);
  });

  it("agregar otro pack reemplaza también los modelos", () => {
    const a = cartReducer(ESTADO_INICIAL, { type: "agregarBundle", id: "3", modelos: ["azul", "azul", "azul"] });
    const b = cartReducer(a, { type: "agregarBundle", id: "1", modelos: ["rosa"] });
    expect(b.modelos).toEqual(["rosa"]);
  });

  it("el stepper del pack de 1 suma Azul al final y quita del final", () => {
    let s = cartReducer(ESTADO_INICIAL, { type: "agregarBundle", id: "1", modelos: ["rosa"] });
    s = cartReducer(s, { type: "subirCantidad" });
    expect(s.modelos).toEqual(["rosa", "azul"]);
    s = cartReducer(s, { type: "bajarCantidad" });
    expect(s.modelos).toEqual(["rosa"]);
  });

  it("quitar el pack vacía los modelos", () => {
    const s = cartReducer(conPack({ packId: "2", modelos: ["azul", "rosa"] }), {
      type: "quitarBundle",
    });
    expect(s.modelos).toEqual([]);
  });

  it("los modelos no cambian ningún importe", () => {
    const negro = totalesDeEstado(conPack({ packId: "3", modelos: ["negro", "negro", "negro"] }));
    const mix = totalesDeEstado(conPack({ packId: "3", modelos: ["verde", "rosa", "floral"] }));
    expect(mix).toEqual(negro);
  });

  it("la extra nace en Azul, se cambia y vuelve a Azul al quitarla", () => {
    let s = cartReducer(conPack({ packId: "2", modelos: ["verde", "verde"] }), {
      type: "agregarExtra",
    });
    expect(s.modeloExtra).toBe("azul");
    s = cartReducer(s, { type: "cambiarModeloExtra", modelo: "rosa" });
    expect(s.modeloExtra).toBe("rosa");
    s = cartReducer(s, { type: "quitarExtra" });
    expect(s.modeloExtra).toBe("azul");
  });

  it("un carrito guardado antes de los modelos se hidrata en Azul", () => {
    const s = cartReducer(ESTADO_INICIAL, {
      type: "hidratar",
      estado: { packId: "3", packQty: 1, hasExtra: true },
    });
    expect(s.modelos).toEqual(["azul", "azul", "azul"]);
    expect(s.modeloExtra).toBe("azul");
  });

  it("hidratar conserva modelos válidos y corrige el largo", () => {
    const s = cartReducer(ESTADO_INICIAL, {
      type: "hidratar",
      estado: { packId: "2", packQty: 1, hasExtra: false, modelos: ["floral", "gris", "rosa"] },
    });
    expect(s.modelos).toEqual(["floral", "gris"]);
  });
});

/* ------------------------------------------------------------------ */

describe("checkout — modelos desde el carrito o desde Comprar ahora", () => {
  it("caso B por query params: Floral, Gris", () => {
    const p = pedidoDesdeParams({ pack: "2", modelos: "floral,gris" })!;
    expect(p.modelos).toEqual(["floral", "gris"]);
  });

  it("un link viejo sin `modelos` sigue funcionando, en Azul", () => {
    const p = pedidoDesdeParams({ pack: "3" })!;
    expect(p.modelos).toEqual(["azul", "azul", "azul"]);
    expect(p.modeloExtra).toBeUndefined();
  });

  it("params con más o menos modelos que el pack se ajustan al pack", () => {
    expect(pedidoDesdeParams({ pack: "1", modelos: "azul,rosa" })!.modelos).toEqual(["azul"]);
    expect(pedidoDesdeParams({ pack: "3", modelos: "verde" })!.modelos).toEqual([
      "verde",
      "azul",
      "azul",
    ]);
  });

  it("el pack de 1 con cantidad 2 lleva dos modelos", () => {
    const p = pedidoDesdeParams({ pack: "1", qty: "2", modelos: "verde,rosa" })!;
    expect(p.modelos).toEqual(["verde", "rosa"]);
  });

  it("modelosDelPedido: la extra solo tiene modelo si hay extra", () => {
    expect(
      modelosDelPedido({ packId: "1", qty: 1, extra: false, modeloExtra: "rosa" }).modeloExtra,
    ).toBeNull();
    expect(modelosDelPedido({ packId: "1", qty: 1, extra: true }).modeloExtra).toBe("azul");
  });

  it("los totales del checkout no dependen de los modelos", () => {
    const a = totalesCheckout({ packId: "3", qty: 1, extra: true }, "interior", true);
    const b = totalesCheckout(
      { packId: "3", qty: 1, extra: true, modelos: ["rosa", "verde", "azul"], modeloExtra: "floral" },
      "interior",
      true,
    );
    expect(b).toEqual(a);
  });

  it("ida y vuelta por el query param", () => {
    expect(modelosDesdeParam(modelosAParam(["negro", "azul", "floral"]))).toEqual([
      "negro",
      "azul",
      "floral",
    ]);
  });
});

/* ------------------------------------------------------------------ */

describe("modelosDeMetadata — pedidos guardados", () => {
  it("lee modelos y modelo extra", () => {
    expect(
      modelosDeMetadata({ origen: "checkout_web", modelos: ["negro", "azul"], modelo_extra: "rosa" }),
    ).toEqual({ pack: ["negro", "azul"], extra: "rosa" });
  });

  it("pedidos anteriores o manuales: vacío, sin undefined ni null en la lista", () => {
    expect(modelosDeMetadata({ origen: "panel_admin", unidades: 2 })).toEqual({
      pack: [],
      extra: null,
    });
    expect(modelosDeMetadata(null)).toEqual({ pack: [], extra: null });
    expect(modelosDeMetadata(undefined)).toEqual({ pack: [], extra: null });
    expect(modelosDeMetadata("{}")).toEqual({ pack: [], extra: null });
  });

  it("datos rotos se filtran en lugar de romper", () => {
    expect(modelosDeMetadata({ modelos: ["azul", null, 3, ""], modelo_extra: 5 })).toEqual({
      pack: ["azul"],
      extra: null,
    });
    expect(modelosDeMetadata({ modelos: "azul" })).toEqual({ pack: [], extra: null });
  });
});

describe("admin — modelos elegidos agrupados desde orders.metadata", () => {
  const grupos = (metadata: unknown) => {
    const m = modelosDeMetadata(metadata);
    return {
      pack: agruparModelos(m.pack).map((g) => `${g.cantidad} × ${g.nombre}`),
      extra: agruparModelos(m.extra ? [m.extra] : []).map((g) => `${g.cantidad} × ${g.nombre}`),
    };
  };

  it("1. tres modelos diferentes", () => {
    expect(grupos({ origen: "checkout_web", modelos: ["verde", "rosa", "azul"] })).toEqual({
      pack: ["1 × Verde", "1 × Rosa", "1 × Azul"],
      extra: [],
    });
  });

  it("2. dos iguales y uno distinto se agrupan, en orden de aparición", () => {
    expect(grupos({ modelos: ["negro", "rosa", "negro"] }).pack).toEqual([
      "2 × Negro",
      "1 × Rosa",
    ]);
  });

  it("3. pedido antiguo sin modelos: nada que mostrar", () => {
    expect(grupos({ origen: "checkout_web", unidades: 2, envio_gratis: false })).toEqual({
      pack: [],
      extra: [],
    });
    expect(grupos(null)).toEqual({ pack: [], extra: [] });
  });

  it("4. la pulsera extra queda separada del pack", () => {
    expect(
      grupos({ modelos: ["negro", "negro", "rosa"], modelo_extra: "azul" }),
    ).toEqual({ pack: ["2 × Negro", "1 × Rosa"], extra: ["1 × Azul"] });
  });
});
