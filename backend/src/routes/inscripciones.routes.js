
const express = require("express");
const { authenticate } = require("../middleware/auth.middleware");
const {
  crearInscripcion,
} = require("../controllers/inscripciones.controller");

const router = express.Router();

router.post("/", authenticate, crearInscripcion);

module.exports = router;
