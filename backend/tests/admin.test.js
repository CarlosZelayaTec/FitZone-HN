const { test } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const pool = require("../src/config/db");
const app = require("../src/app");

test("el administrador verifica el rol y permite revocar sesiones", async (t) => {
  process.env.ADMIN_USERNAME = "admin";
  process.env.ADMIN_PASSWORD = "admin";
  process.env.JWT_SECRET = "clave-local-de-la-prueba-de-administracion";

  let errorConexion;
  const revocados = new Set();
  const consultas = t.mock.method(pool, "query", async (sql, params) => {
    if (errorConexion) throw errorConexion;

    if (sql.includes("SELECT 1 FROM sesiones_revocadas")) {
      return { rowCount: revocados.has(params[0]) ? 1 : 0 };
    }

    if (sql.includes("INSERT INTO sesiones_revocadas")) {
      revocados.add(params[0]);
      return { rowCount: 1 };
    }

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
  assert.equal(consultas.mock.callCount(), 2);

  const datos = await resumen(token);
  assert.equal(datos.status, 200);
  assert.equal(datos.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await datos.json(), { clientes: [], membresias: [], sedes: [] });
  assert.equal(consultas.mock.callCount(), 6);

  const salida = await fetch(base + "/auth/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });

  assert.equal(salida.status, 200);
  assert.equal((await resumen(token)).status, 401);

  const nuevaRespuesta = await login("admin");
  assert.equal(nuevaRespuesta.status, 200);
  const nuevaSesion = await nuevaRespuesta.json();

  assert.notEqual(nuevaSesion.token, token);
  assert.equal((await resumen(nuevaSesion.token)).status, 200);

  errorConexion = new AggregateError([{ code: "ECONNREFUSED" }]);
  assert.equal((await resumen(nuevaSesion.token)).status, 401);

  errorConexion = undefined;
  delete process.env.ADMIN_PASSWORD;
  assert.equal((await resumen(nuevaSesion.token)).status, 401);
});
