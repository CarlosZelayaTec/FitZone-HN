const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  crearEntrenadorController,
} = require("../controllers/entrenador.controller");

const router = express.Router();

const limitarSolicitudes = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    const retryAfterSeconds = Number(res.getHeader("Retry-After")) || 15 * 60;
    return res.status(429).json({
      message: "Has enviado muchas consultas. Espera antes de volver a intentarlo.",
      retryAfterSeconds,
    });
  },
});

const { authenticate } = require("../middleware/auth.middleware");
router.post("/", limitarSolicitudes, (req, res, next) =>
  req.headers.authorization ? authenticate(req, res, next) : next(), crearEntrenadorController());

module.exports = router;
