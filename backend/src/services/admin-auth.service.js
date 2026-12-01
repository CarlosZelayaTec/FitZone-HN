const { createHash, timingSafeEqual } = require("node:crypto");

function perfilAdmin() {
  const usuario = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  if (!usuario || !process.env.ADMIN_PASSWORD) return null;
  return { id: "admin:env", nombre: "Admin", email: usuario, rol: "admin" };
}

function passwordAdminValida(password) {
  const hash = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD));
}

module.exports = { perfilAdmin, passwordAdminValida };
