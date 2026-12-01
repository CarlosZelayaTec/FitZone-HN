const express = require("express");
const pool = require("../config/db");
const { authenticate, authorizeRoles } = require("../middleware/auth.middleware");

const router = express.Router();
router.use(authenticate, authorizeRoles("admin"));

const erroresConexion = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "57P01", "57P03", "53300"]);

router.get("/resumen", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const [clientes, membresias, sedes] = await Promise.all([
      pool.query(`
        SELECT u.id, u.nombre, u.fecha_registro, membresia.plan, membresia.sede,
          COALESCE(membresia.estado, 'sin_membresia') AS estado
        FROM usuarios u
        LEFT JOIN LATERAL (
          SELECT p.nombre AS plan, s.nombre AS sede,
            CASE i.estado::text WHEN 'aprobada' THEN 'activa' ELSE i.estado::text END AS estado
          FROM inscripciones i
          JOIN planes p ON p.id = i.plan_id
          JOIN sedes s ON s.id = i.sede_id
          WHERE i.usuario_id = u.id
          ORDER BY (i.estado = 'aprobada') DESC NULLS LAST, i.fecha_solicitud DESC NULLS LAST, i.id DESC
          LIMIT 1
        ) membresia ON TRUE
        WHERE u.rol = 'cliente'
        ORDER BY u.fecha_registro DESC NULLS LAST, u.id DESC
      `),
      pool.query("SELECT id, nombre, precio FROM planes ORDER BY precio, nombre"),
      pool.query("SELECT id, nombre, ubicacion FROM sedes ORDER BY nombre"),
    ]);
    res.json({ clientes: clientes.rows, membresias: membresias.rows, sedes: sedes.rows });
  } catch (error) {
    console.error("Error al consultar el resumen administrativo:", error.code);
    if (erroresConexion.has(error.code) || error.code?.startsWith("08") ||
        error.errors?.some(({ code }) => erroresConexion.has(code))) {
      return res.status(503).json({ message: "No hay conexión con la base de datos. Las cifras y los registros se mostrarán cuando se restablezca la conexión." });
    }
    res.status(500).json({ message: "No se pudo cargar el panel administrativo." });
  }
});

module.exports = router;
