BEGIN;

ALTER TABLE usuario
ADD COLUMN IF NOT EXISTS totp_secreto TEXT;

ALTER TABLE usuario
ADD COLUMN IF NOT EXISTS totp_habilitado BOOLEAN
NOT NULL DEFAULT FALSE;

ALTER TABLE usuario
ADD COLUMN IF NOT EXISTS totp_ultimo_periodo BIGINT;

CREATE TABLE IF NOT EXISTS desafio_2fa (
    id_desafio TEXT PRIMARY KEY,
    id_usuario TEXT NOT NULL
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    secreto_temporal TEXT,
    intentos INTEGER NOT NULL DEFAULT 0
        CHECK (intentos BETWEEN 0 AND 5),
    usado BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expira_en TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_desafio_2fa_usuario
ON desafio_2fa(id_usuario);

COMMIT;