const { createHmac, timingSafeEqual } = require("node:crypto");

function firmarRutina(usuario, objetivo, texto) {
  return createHmac("sha256", process.env.JWT_SECRET)
    .update(JSON.stringify(["fitzone-rutina", String(usuario), objetivo, texto]))
    .digest("hex");
}

function verificarRutina(usuario, objetivo, texto, firma) {
  return typeof firma === "string" && /^[0-9a-f]{64}$/.test(firma) &&
    timingSafeEqual(Buffer.from(firma, "hex"), Buffer.from(firmarRutina(usuario, objetivo, texto), "hex"));
}

module.exports = { firmarRutina, verificarRutina };
