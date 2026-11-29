const { test } = require("node:test");
const assert = require("node:assert/strict");
const { verificarTransaccion } = require("../src/services/tilopay.service");
const { firmarRutina, verificarRutina } = require("../src/services/rutina.service");

const order = { orden_pago: "orden-1", precio_mensual: "599.00" };
const settings = { merchantId: "42" };
const payment = {
  orderNumber: order.orden_pago, code: "1", capture: "Capture", type: "Payment",
  currency: "HNL", amount: "599.00", merchantId: "42", environment: "Test",
  last: "0123", auth: "504234", id_tilopay: 123, card: "4021",
};
const response = (...items) => ({ type: "200", response: items });

test("acepta solamente los metadatos autorizados de una captura de prueba para la orden", () => {
  assert.deepEqual(verificarTransaccion(response(payment), settings, order), {
    id: "123", brand: "Visa", last: "0123", auth: "504234",
  });
  for (const changes of [{ amount: "1.00" }, { merchantId: "43" }, { currency: "USD" },
    { environment: "Prod" }, { environment: undefined }, { last: "012345678" }]) {
    assert.throws(() => verificarTransaccion(response({ ...payment, ...changes }), settings, order));
  }
  assert.throws(() => verificarTransaccion(response(payment, payment), settings, order));
  assert.equal(verificarTransaccion(response({ ...payment, code: "2" }), settings, order), null);
  assert.equal(verificarTransaccion(response({ ...payment, orderNumber: "otra" }), settings, order), null);
});

test("la firma de una rutina protege su contenido y la vincula a un usuario", () => {
  process.env.JWT_SECRET = "solo-para-esta-prueba";
  const firma = firmarRutina(4, "Fuerza", "Rutina de prueba");
  assert.equal(verificarRutina("4", "Fuerza", "Rutina de prueba", firma), true);
  assert.equal(verificarRutina(5, "Fuerza", "Rutina de prueba", firma), false);
  assert.equal(verificarRutina(4, "Fuerza", "Contenido alterado", firma), false);
});
