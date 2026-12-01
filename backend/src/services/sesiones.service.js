const { createHash } = require("node:crypto");
const pool = require("../config/db");

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function tokenRevocado(token) {
  const resultado = await pool.query(
    `SELECT 1 FROM sesiones_revocadas
     WHERE token_hash = $1
     AND fecha_expiracion > NOW()`,
    [hashToken(token)]
  );

  return resultado.rowCount > 0;
}

async function revocarToken(token, expiracion) {
  await pool.query(
    `INSERT INTO sesiones_revocadas
     (token_hash, fecha_expiracion)
     VALUES ($1, to_timestamp($2))
     ON CONFLICT (token_hash) DO NOTHING`,
    [hashToken(token), expiracion]
  );
}

module.exports = { tokenRevocado, revocarToken };
