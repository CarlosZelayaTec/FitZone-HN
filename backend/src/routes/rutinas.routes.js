const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth.middleware");
const { verificarRutina } = require("../services/rutina.service");

const router = express.Router();
router.use(authenticate);

router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id_rutina, objetivo, respuesta_ia, fecha_generacion FROM rutinas_ia WHERE id_usuario = $1 ORDER BY fecha_generacion DESC, id_rutina DESC",
      [req.user.id]);
    res.json({ rutinas: rows });
  } catch {
    res.status(503).json({ message: "No se pudieron consultar tus rutinas." });
  }
});

router.post("/", async (req, res) => {
  const { objetivo, texto, firma } = req.body ?? {};
  if (typeof objetivo !== "string" || !objetivo || objetivo.length > 100 ||
      typeof texto !== "string" || !texto || texto.length > 10000 ||
      !verificarRutina(req.user.id, objetivo, texto, firma)) {
    return res.status(400).json({ message: "Selecciona una rutina generada en tu sesión." });
  }
  try {
    await pool.query("INSERT INTO rutinas_ia (id_usuario, objetivo, respuesta_ia) VALUES ($1,$2,$3)", [req.user.id, objetivo, texto]);
    return res.status(201).json({ guardada: true });
  } catch {
    return res.status(503).json({ message: "No se pudo guardar la rutina." });
  }
});

module.exports = router;
