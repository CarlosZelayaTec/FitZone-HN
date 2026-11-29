const API = "https://app.tilopay.com/api/v1";

function config() {
  const { TILOPAY_TEST_ENABLED, TILOPAY_API_USER, TILOPAY_API_PASSWORD, TILOPAY_KEY, TILOPAY_MERCHANT_ID, FITZONE_CHECKOUT_RETURN_URL } = process.env;
  if (TILOPAY_TEST_ENABLED !== "true" || !TILOPAY_API_USER || !TILOPAY_API_PASSWORD ||
      !TILOPAY_KEY || !TILOPAY_MERCHANT_ID || !FITZONE_CHECKOUT_RETURN_URL) {
    throw Object.assign(new Error("El checkout de pruebas aún no está configurado."), { status: 503 });
  }
  const redirect = new URL(FITZONE_CHECKOUT_RETURN_URL);
  if (redirect.protocol !== "https:" && !(redirect.protocol === "http:" && redirect.hostname === "localhost")) {
    throw new Error("URL de retorno inválida.");
  }
  return { apiuser: TILOPAY_API_USER, password: TILOPAY_API_PASSWORD, key: TILOPAY_KEY, merchantId: TILOPAY_MERCHANT_ID, redirect: redirect.href };
}

async function post(path, body, token) {
  const response = await fetch(API + path, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Error de Tilopay.");
  return response.json();
}

async function call(path, settings, body) {
  const login = await post("/login", { apiuser: settings.apiuser, password: settings.password });
  if (typeof login.access_token !== "string" || !login.access_token) throw new Error("Token de Tilopay inválido.");
  return post(path, { ...body, key: settings.key }, login.access_token);
}

async function crearCheckout(settings, order, buyer) {
  const result = await call("/processPayment", settings, {
    redirect: settings.redirect, orderNumber: order.orden_pago,
    amount: order.precio_mensual, currency: "HNL", capture: "1",
    subscription: "0", platform: "api", token_version: "v2",
    ...buyer, billToCountry: "HN",
  });
  if (result.type !== "100") throw new Error("Tilopay no creó el checkout.");
  const url = new URL(result.url);
  if (url.origin !== "https://secure.tilopay.com" || url.username || url.password) throw new Error("Checkout inválido.");
  return url.href;
}

function franquicia(card) {
  const prefix = String(card ?? "");
  if (!/^\d{4}$/.test(prefix)) throw new Error("Prefijo de tarjeta inválido.");
  if (/^4/.test(prefix)) return "Visa";
  if (/^5[1-5]/.test(prefix) || (+prefix >= 2221 && +prefix <= 2720)) return "Mastercard";
  if (/^3[47]/.test(prefix)) return "American Express";
  return "No determinada";
}

function verificarTransaccion(result, settings, order) {
  if (String(result.type) !== "200" || !Array.isArray(result.response)) throw new Error("Consulta de Tilopay inválida.");
  const payments = result.response.filter((item) =>
    item.orderNumber === order.orden_pago && String(item.code) === "1" &&
    item.capture === "Capture" && item.type === "Payment");
  if (payments.length === 0) return null;
  const [payment] = payments;
  if (payments.length !== 1 || payment.currency !== "HNL" ||
      !/^\d+(\.\d{1,2})?$/.test(String(payment.amount)) ||
      Number(payment.amount) !== Number(order.precio_mensual) ||
      String(payment.merchantId) !== settings.merchantId ||
      String(payment.environment).toLowerCase() !== "test" ||
      !/^\d{4}$/.test(String(payment.last)) ||
      !/^[a-z0-9-]{1,30}$/i.test(String(payment.auth ?? "")) ||
      !/^\d{1,30}$/.test(String(payment.id_tilopay))) {
    throw new Error("La transacción de Tilopay no coincide con la orden.");
  }
  return { id: String(payment.id_tilopay), auth: String(payment.auth), last: String(payment.last), brand: franquicia(payment.card) };
}

async function consultar(settings, order) {
  const result = await call("/consult", settings, { orderNumber: order.orden_pago, merchantId: settings.merchantId });
  return verificarTransaccion(result, settings, order);
}

module.exports = { config, crearCheckout, consultar, verificarTransaccion };
