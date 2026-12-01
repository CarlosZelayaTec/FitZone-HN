const { test } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const pool = require("../src/config/db");
const app = require("../src/app");

test("el administrador de entorno se autentica sin PostgreSQL y el resumen verifica el rol", async (t) => {
  process.env.ADMIN_USERNAME = "admin";
  process.env.ADMIN_PASSWORD = "admin";
  process.env.JWT_SECRET = "clave-local-de-la-prueba-de-administracion";

  let errorConexion;
  const consultas = t.mock.method(pool, "query", async () => {
    if (errorConexion) throw errorConexion;
    return { rows: [] };
  });
  const servidor = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => servidor.once("listening", resolve).once("error", reject));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const base = `http://127.0.0.1:${servidor.address().port}/api`;
  const login = (password) => fetch(`${base}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin", password }),
  });
  const resumen = (token) => fetch(`${base}/admin/resumen`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  assert.equal((await login("incorrecta")).status, 401);
  assert.equal((await resumen()).status, 401);
  assert.equal((await resumen("token-invalido")).status, 401);
  const cliente = jwt.sign({ sub: 1, rol: "cliente" }, process.env.JWT_SECRET);
  assert.equal((await resumen(cliente)).status, 403);
  const expirado = jwt.sign({ sub: "admin:env", rol: "admin" }, process.env.JWT_SECRET, { expiresIn: -1 });
  assert.equal((await resumen(expirado)).status, 401);
  const respuesta = await login("admin");
  assert.equal(respuesta.status, 200);
  const { token, usuario } = await respuesta.json();
  assert.deepEqual(usuario, { id: "admin:env", nombre: "Admin", email: "admin", rol: "admin" });
  const perfil = await fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${token}` } });
  assert.deepEqual(await perfil.json(), { usuario });
  assert.equal(consultas.mock.callCount(), 0);

  const datos = await resumen(token);
  assert.equal(datos.status, 200);
  assert.equal(datos.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await datos.json(), { clientes: [], membresias: [], sedes: [] });
  assert.equal(consultas.mock.callCount(), 3);

  errorConexion = new AggregateError([{ code: "ECONNREFUSED" }]);
  const sinConexion = await resumen(token);
  assert.equal(sinConexion.status, 503);
  assert.match((await sinConexion.json()).message, /No hay conexión con la base de datos/);
  assert.equal((await login("admin")).status, 200);
  assert.equal((await fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${token}` } })).status, 200);
  delete process.env.ADMIN_PASSWORD;
  assert.equal((await resumen(token)).status, 401);
});
