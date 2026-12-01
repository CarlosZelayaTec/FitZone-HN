const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/users.routes");
const inscripcionesRoutes = require("./routes/inscripciones.routes");
const entrenadorRoutes = require("./routes/entrenador.routes");
const rutinasRoutes = require("./routes/rutinas.routes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "API FitZone-HN funcionando",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", require("./routes/admin.routes"));
app.use("/api/users", userRoutes);
app.use("/api/entrenador", entrenadorRoutes);
app.use("/api/inscripciones", inscripcionesRoutes);
app.use("/api/rutinas", rutinasRoutes);

app.use((req, res) => {
  res.status(404).json({
    message: "Ruta no encontrada",
  });
});

module.exports = app;
