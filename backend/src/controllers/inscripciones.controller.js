
const pool = require("../config/db");

const crearInscripcion = async (req, res) => {
  try {
    const { sedeId, planId } = req.body || {};
    const usuarioId = req.user.id;

    if (
      typeof sedeId !== "string" ||
      typeof planId !== "string" ||
      !sedeId.trim() ||
      !planId.trim()
    ) {
      return res.status(400).json({
        message: "Selecciona una sede y un plan válido",
      });
    }

    const resultado = await pool.query(
      `INSERT INTO inscripciones
        (usuario_id, sede_id, plan_id, precio_mensual)
       SELECT $1, s.id, p.id, p.precio
       FROM sedes s
       CROSS JOIN planes p
       WHERE s.codigo = $2
         AND p.codigo = $3
       RETURNING
         id,
         usuario_id,
         sede_id,
         plan_id,
         precio_mensual,
         estado,
         fecha_solicitud`,
      [usuarioId, sedeId, planId]
    );

    if (resultado.rowCount === 0) {
      return res.status(400).json({
        message: "La sede o el plan seleccionado no existe",
      });
    }

    return res.status(201).json({
      message: "Solicitud de inscripción registrada correctamente",
      inscripcion: resultado.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Ya tienes una solicitud pendiente para esta sede y plan",
      });
    }

    if (error.code === "23503") {
      return res.status(400).json({
        message: "El usuario o la selección no es válida",
      });
    }

    console.error("Error al registrar inscripción:", error.message);

    return res.status(500).json({
      message: "No se pudo registrar la inscripción",
    });
  }
};

module.exports = { crearInscripcion };
