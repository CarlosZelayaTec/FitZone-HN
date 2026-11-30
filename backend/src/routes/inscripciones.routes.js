const express = require("express");
const { randomUUID } = require("node:crypto");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth.middleware");
const gateway = require("../services/tilopay.service");

const router = express.Router();
router.use(authenticate);

const billingFields = ["FirstName", "LastName", "Address", "City", "State", "ZipPostCode", "Telephone"];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function route(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      res.status(error.status || 502).json({ message: error.status ? error.message : "No se pudo completar la operación. Consulta el estado antes de volver a pagar." });
    }
  };
}

async function transaction(handler) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await handler(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

router.get("/", route(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT i.id, i.estado, i.precio_mensual, i.orden_pago, i.fecha_vencimiento,
              p.codigo AS plan_codigo,
              s.codigo AS sede_codigo,
              p.nombre AS plan, s.nombre AS sede
       FROM inscripciones i JOIN planes p ON p.id = i.plan_id JOIN sedes s ON s.id = i.sede_id
      WHERE i.usuario_id = $1 ORDER BY i.fecha_solicitud DESC, i.id DESC`, [req.user.id]);
  res.json({ inscripciones: rows });
}));

router.post("/checkout", route(async (req, res) => {
  const settings = gateway.config();
  const { sede, plan, precio, facturacion } = req.body ?? {};
  if (typeof sede !== "string" || typeof plan !== "string" || !Number.isFinite(precio)) fail(400, "Selecciona una sede y un plan válidos.");
  const buyer = {};
  for (const field of billingFields) {
    const value = facturacion?.[field];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 100) fail(400, "Completa los datos de facturación.");
    buyer["billTo" + field] = value.trim();
  }
  buyer.billToAddress2 = buyer.billToAddress;

  const order = await transaction(async (db) => {
    const { rows: [user] } = await db.query("SELECT email FROM usuarios WHERE id = $1 FOR UPDATE", [req.user.id]);
    if (!user) fail(401, "Inicia sesión nuevamente.");
    buyer.billToEmail = user.email;
    const { rows: [selection] } = await db.query(
      "SELECT s.id AS sede_id, p.id AS plan_id, p.precio FROM sedes s CROSS JOIN planes p WHERE s.codigo = $1 AND p.codigo = $2",
      [sede, plan]);
    if (!selection) fail(404, "La sede o membresía no está disponible.");
    if (Number(selection.precio) !== precio || precio <= 0) fail(409, "El precio del catálogo cambió. Consulta a FitZone-HN antes de pagar.");
    const { rows: [active] } = await db.query(
      "SELECT * FROM inscripciones WHERE usuario_id = $1 AND sede_id = $2 AND plan_id = $3 AND estado IN ('aprobada', 'pendiente') ORDER BY estado LIMIT 1",
      [req.user.id, selection.sede_id, selection.plan_id]);
    if (active?.estado === "aprobada") fail(409, "Ya tienes esta membresía activa.");
    if (active) {
      if (Number(active.precio_mensual) !== precio || !active.orden_pago) fail(409, "Tienes una inscripción pendiente que requiere revisión.");
      return active;
    }
    const { rows: [created] } = await db.query(
      `INSERT INTO inscripciones (usuario_id, sede_id, plan_id, precio_mensual, estado, orden_pago)
       VALUES ($1,$2,$3,$4,'pendiente',$5) RETURNING *`,
      [req.user.id, selection.sede_id, selection.plan_id, selection.precio, randomUUID()]);
    return created;
  });

  const url = await transaction(async (db) => {
    const { rows: [current] } = await db.query("SELECT * FROM inscripciones WHERE id = $1 FOR UPDATE", [order.id]);
    if (current.estado !== "pendiente") fail(409, "Esta orden ya fue procesada.");
    if (current.checkout_url) return current.checkout_url;
    const checkoutUrl = await gateway.crearCheckout(settings, current, buyer);
    await db.query("UPDATE inscripciones SET checkout_url = $2 WHERE id = $1", [order.id, checkoutUrl]);
    return checkoutUrl;
  });
  res.json({ url });
}));

router.post("/verificar", route(async (req, res) => {
  const orden = req.body?.orden;
  if (typeof orden !== "string" || !uuid.test(orden)) fail(400, "Referencia inválida.");
  const { rows: [order] } = await pool.query(
    "SELECT * FROM inscripciones WHERE orden_pago = $1 AND usuario_id = $2", [orden, req.user.id]);
  if (!order) fail(404, "Orden no encontrada.");
  if (order.estado !== "pendiente") return res.json({ estado: order.estado });
  const payment = await gateway.consultar(gateway.config(), order);
  if (!payment) return res.json({ estado: "pendiente" });
  const estado = await transaction(async (db) => {
    const { rows: [current] } = await db.query(
      "SELECT i.estado, p.nombre FROM inscripciones i JOIN planes p ON p.id = i.plan_id WHERE i.id = $1 FOR UPDATE OF i", [order.id]);
    if (current.estado !== "pendiente") return current.estado;
    await db.query(
      `INSERT INTO pagos (id_usuario, plan, monto, franquicia, ultimos_digitos, codigo_autorizacion, estado, inscripcion_id, transaccion_pasarela)
       VALUES ($1,$2,$3,$4,$5,$6,'APROBADO',$7,$8)`,
      [req.user.id, current.nombre, order.precio_mensual, payment.brand, payment.last, payment.auth, order.id, payment.id]);
    await db.query("UPDATE inscripciones SET estado = 'aprobada', checkout_url = NULL WHERE id = $1", [order.id]);
    return "aprobada";
  });
  res.json({ estado });
}));

router.post("/:id/cancelar", route(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) fail(400, "Inscripción inválida.");
  const { rows: [subscription] } = await pool.query(
    `UPDATE inscripciones SET estado = 'cancelada'
      WHERE id = $1 AND usuario_id = $2 AND estado IN ('aprobada','cancelada')
        AND orden_pago IS NOT NULL RETURNING id, estado`, [req.params.id, req.user.id]);
  if (!subscription) fail(404, "No hay una inscripción de pago único disponible para cancelar.");
  res.json(subscription);
}));


router.post("/pago-demo", route(async (req, res) => {
  const { sede, plan, precio, ultimos_digitos } = req.body ?? {};

  if (typeof sede !== "string" || typeof plan !== "string" ||
      !Number.isFinite(precio) || precio <= 0 ||
      typeof ultimos_digitos !== "string" ||
      !/^[0-9]{4}$/.test(ultimos_digitos)) {
    fail(400, "Verifica los datos del pago de demostracion.");
  }

  const resultado = await transaction(async (db) => {
    const { rows: [user] } = await db.query(
      "SELECT id FROM usuarios WHERE id = $1 FOR UPDATE",
      [req.user.id]);

    if (!user) fail(401, "Inicia sesion nuevamente.");

    const { rows: [selection] } = await db.query(
      "SELECT s.id AS sede_id, p.id AS plan_id, p.nombre, p.precio FROM sedes s CROSS JOIN planes p WHERE s.codigo = $1 AND p.codigo = $2",
      [sede, plan]);

    if (!selection) fail(404, "Membresia no disponible.");
    if (Number(selection.precio) !== precio)
      fail(409, "El precio de la membresia cambio.");

    const { rows: [pendiente] } = await db.query(
      "SELECT id FROM inscripciones WHERE usuario_id = $1 AND estado = 'pendiente' LIMIT 1",
      [req.user.id]);

    if (pendiente) fail(409, "Tienes un pago pendiente de revision.");

    const { rows: [active] } = await db.query(
      "SELECT * FROM inscripciones WHERE usuario_id = $1 AND estado = 'aprobada' FOR UPDATE",
      [req.user.id]);

    const orden = randomUUID();
    let inscripcion;

    if (active) {
      const { rows: [actualizada] } = await db.query(
        `UPDATE inscripciones
         SET sede_id = $2,
             plan_id = $3,
             precio_mensual = $4,
             fecha_vencimiento =
               GREATEST(COALESCE(fecha_vencimiento, NOW()), NOW())
               + INTERVAL '1 month'
         WHERE id = $1
         RETURNING id, fecha_vencimiento`,
        [active.id, selection.sede_id,
         selection.plan_id, selection.precio]);

      inscripcion = actualizada;
    } else {
      const { rows: [creada] } = await db.query(
        `INSERT INTO inscripciones
         (usuario_id, sede_id, plan_id, precio_mensual,
          estado, orden_pago, fecha_vencimiento)
         VALUES ($1,$2,$3,$4,'aprobada',$5,
                 NOW() + INTERVAL '1 month')
         RETURNING id, fecha_vencimiento`,
        [req.user.id, selection.sede_id, selection.plan_id,
         selection.precio, orden]);

      inscripcion = creada;
    }

    await db.query(
      `INSERT INTO pagos
       (id_usuario, plan, monto, franquicia, ultimos_digitos,
        codigo_autorizacion, estado, inscripcion_id,
        transaccion_pasarela)
       VALUES ($1,$2,$3,'DEMO',$4,$5,'APROBADO',$6,$7)`,
      [req.user.id, selection.nombre, selection.precio,
       ultimos_digitos, "DEMO-" + orden.slice(0,18),
       inscripcion.id, "DEMO-" + orden]);

    return {
      id: inscripcion.id,
      estado: "aprobada",
      orden,
      renovada: Boolean(active),
      fecha_vencimiento: inscripcion.fecha_vencimiento
    };
  });

  res.status(201).json(resultado);
}));


router.get("/historial-pagos", route(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id_pago, plan, monto, franquicia,
            ultimos_digitos, estado, fecha_pago
       FROM pagos
      WHERE id_usuario = $1
      ORDER BY fecha_pago DESC, id_pago DESC`,
    [req.user.id]
  );

  res.json({ pagos: rows });
}));


router.post("/cambiar-sede", route(async (req, res) => {
  const { sede } = req.body ?? {};

  if (typeof sede !== "string" || !sede.trim())
    fail(400, "Selecciona una sede valida.");

  const resultado = await transaction(async (db) => {
    const { rows: [user] } = await db.query(
      "SELECT id FROM usuarios WHERE id = $1 FOR UPDATE",
      [req.user.id]);

    if (!user) fail(401, "Inicia sesion nuevamente.");

    const { rows: [destino] } = await db.query(
      "SELECT id, nombre FROM sedes WHERE codigo = $1",
      [sede]);

    if (!destino) fail(404, "Sede no disponible.");

    const { rows: [actualizada] } = await db.query(
      `UPDATE inscripciones
       SET sede_id = $2
       WHERE usuario_id = $1 AND estado = 'aprobada'
       RETURNING id, precio_mensual, fecha_vencimiento`,
      [req.user.id, destino.id]);

    if (!actualizada)
      fail(404, "No tienes una membresia activa.");

    return { ...actualizada, sede: destino.nombre };
  });

  res.json(resultado);
}));

module.exports = router;
