
import { db } from './db.js';

export async function inicializarRecuperacion() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS token_recuperacion (
      id_token UUID PRIMARY KEY,
      id_usuario TEXT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expira_en TIMESTAMPTZ NOT NULL,
      usado BOOLEAN NOT NULL DEFAULT FALSE,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_token_recuperacion_usuario
    ON token_recuperacion(id_usuario);

    CREATE INDEX IF NOT EXISTS idx_token_recuperacion_expira
    ON token_recuperacion(expira_en);
  `);
}
