const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { perfilAdmin } = require("../services/admin-auth.service");
const {
  register,
  login,
} = require("../controllers/auth.controller");

const router = express.Router();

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
