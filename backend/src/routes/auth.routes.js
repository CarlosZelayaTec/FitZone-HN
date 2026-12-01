const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { perfilAdmin } = require("../services/admin-auth.service");
const {
  register,
  login,
} = require("../controllers/auth.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { revocarToken } = require("../services/sesiones.service");

const router = express.Router();

router.post("/logout", authenticate, async (req, res) => {
  try {
    await revocarToken(req.authToken, req.authExp);
    return res.json({ message: "Sesión cerrada correctamente" });
  } catch (error) {
    return res.status(500).json({
      message: "No se pudo cerrar la sesión. Inténtalo nuevamente."
    });
  }
});

router.post("/register", register);
const limitarAdmin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (req) => {
    const admin = perfilAdmin();
    return !admin || typeof req.body?.email !== "string" || req.body.email.trim().toLowerCase() !== admin.email;
  },
  message: { message: "Demasiados intentos de acceso. Inténtalo más tarde." },
});
router.post("/login", limitarAdmin, login);

module.exports = router;
