
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  randomUUID as uid,
  randomBytes,
  createHash
} from 'node:crypto';

import { enviarCorreoRecuperacion } from './correo.js';import { db } from './db.js';
import {
  autenticar,
  requerirRol,
  validar,
  limitarUso,
  SECRET
} from './middleware.js';
import { HttpError } from './errores.js';
import { CasoService } from './services/CasoService.js';
import { SesionService } from './services/SesionService.js';
import { fabricaDesdeEntorno } from './tutor/index.js';

const env = process.env;

const tutor = fabricaDesdeEntorno(env).crear({
  retro: env.RETRO,
  claveIA: env.GEMINI_API_KEY || env.IA_API_KEY,
  modelo: env.IA_MODEL || (
    env.GEMINI_API_KEY
      ? 'gemini-3.5-flash-lite'
      : 'claude-sonnet-5-5'
  ),
  timeoutMs: Number(env.IA_TIMEOUT_MS) || 30000
});

const sesiones = new SesionService(tutor);

export const router = Router();

const esCorreo = (s) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s ?? '');

const firmar = (u) =>
  jwt.sign(
    {
      id: u.id_usuario,
      rol: u.rol,
      nombre: u.nombre_visible
    },
    SECRET,
    { expiresIn: '8h' }
  );

const publico = (u) => ({
  id: u.id_usuario,
  nombre: u.nombre_visible,
  rol: u.rol,
  correo: u.correo_institucional
});

// --- Autenticación ---

router.post(
  '/auth/registro',
  limitarUso(10),
  validar((b) =>
    !b.nombre?.trim()
      ? 'El nombre es obligatorio'
      : !esCorreo(b.correo)
        ? 'Correo inválido'
        : (b.clave ?? '').length < 8
          ? 'La clave debe tener al menos 8 caracteres'
          : null
  ),
  async (req, res) => {
    const { nombre, correo, clave } = req.body;

    const correoNormalizado = correo.toLowerCase();

    const existente = await db.query(
      'SELECT 1 FROM usuario WHERE correo_institucional = $1',
      [correoNormalizado]
    );

    if (existente.rows.length) {
      throw new HttpError(409, 'Ese correo ya está registrado');
    }

    const id = uid();

    await db.query(`
      INSERT INTO usuario (
        id_usuario,
        nombre_visible,
        correo_institucional,
        password_hash,
        rol
      )
      VALUES ($1, $2, $3, $4, 'estudiante')
    `, [
      id,
      nombre.trim(),
      correoNormalizado,
      bcrypt.hashSync(clave, 10)
    ]);

    const resultado = await db.query(
      'SELECT * FROM usuario WHERE id_usuario = $1',
      [id]
    );

    const usuario = resultado.rows[0];

    res.status(201).json({
      token: firmar(usuario),
      usuario: publico(usuario)
    });
  }
);

router.post(
  '/auth/login',
  limitarUso(10),
  validar((b) =>
    !b.correo || !b.clave
      ? 'Completa el correo y la clave'
      : null
  ),
  async (req, res) => {
    const resultado = await db.query(
      'SELECT * FROM usuario WHERE correo_institucional = $1',
      [req.body.correo.toLowerCase()]
    );

    const usuario = resultado.rows[0];

    if (
      !usuario ||
      !bcrypt.compareSync(req.body.clave, usuario.password_hash)
    ) {
      return res.status(401).json({
        error: 'El usuario o la clave no es correcta'
      });
    }

    res.json({
      token: firmar(usuario),
      usuario: publico(usuario)
    });
  }
);


router.post(
  '/auth/recuperar',
  limitarUso(5),
  validar((b) =>
    !esCorreo(b.correo)
      ? 'Correo inválido'
      : null
  ),
  async (req, res) => {
    const correo = req.body.correo.trim().toLowerCase();

    const resultado = await db.query(
      'SELECT id_usuario FROM usuario WHERE correo_institucional = $1',
      [correo]
    );

    const usuario = resultado.rows[0];

    if (usuario) {
      const token = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256')
        .update(token)
        .digest('hex');

      const idToken = uid();

      await db.query(
        `UPDATE token_recuperacion
         SET usado = TRUE
         WHERE id_usuario = $1 AND usado = FALSE`,
        [usuario.id_usuario]
      );

      await db.query(
        `INSERT INTO token_recuperacion
         (id_token, id_usuario, token_hash, expira_en)
         VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes')`,
        [idToken, usuario.id_usuario, tokenHash]
      );

      const enlace =
        `${process.env.FRONTEND_URL}/restablecer/${token}`;

      try {
        await enviarCorreoRecuperacion(correo, enlace);
      } catch (error) {
        await db.query(
          'UPDATE token_recuperacion SET usado = TRUE WHERE id_token = $1',
          [idToken]
        );

        console.error('Error enviando correo de recuperación:', error.message);
      }
    }

    res.json({
      mensaje: 'Si el correo existe, recibirás instrucciones para restablecer tu clave.'
    });
  }
);

router.post(
  '/auth/restablecer',
  limitarUso(5),
  validar((b) =>
    !b.token
      ? 'El token es obligatorio'
      : typeof b.clave !== 'string' || b.clave.length < 8
        ? 'La contraseña debe tener al menos 8 caracteres'
        : null
  ),
  async (req, res) => {
    const tokenHash = createHash('sha256')
      .update(req.body.token)
      .digest('hex');

    const resultado = await db.query(
      `SELECT id_token, id_usuario
       FROM token_recuperacion
       WHERE token_hash = $1
         AND usado = FALSE
         AND expira_en > NOW()`,
      [tokenHash]
    );

    const registro = resultado.rows[0];

    if (!registro) {
      return res.status(400).json({
        error: 'El enlace es inválido o ha expirado. Solicita uno nuevo.'
      });
    }

    const passwordHash = bcrypt.hashSync(req.body.clave, 10);

    const conexion = await db.connect();

    try {
      await conexion.query('BEGIN');

      const bloqueo = await conexion.query(
        `SELECT id_token
         FROM token_recuperacion
         WHERE id_token = $1
           AND usado = FALSE
           AND expira_en > NOW()
         FOR UPDATE`,
        [registro.id_token]
      );

      if (!bloqueo.rows.length) {
        await conexion.query('ROLLBACK');

        return res.status(400).json({
          error: 'El enlace es inválido o ha expirado.'
        });
      }

      await conexion.query(
        `UPDATE usuario
         SET password_hash = $1
         WHERE id_usuario = $2`,
        [passwordHash, registro.id_usuario]
      );

      await conexion.query(
        `UPDATE token_recuperacion
         SET usado = TRUE
         WHERE id_usuario = $1`,
        [registro.id_usuario]
      );

      await conexion.query('COMMIT');

      res.json({
        mensaje: 'Contraseña restablecida correctamente.'
      });
    } catch (error) {
      await conexion.query('ROLLBACK');
      throw error;
    } finally {
      conexion.release();
    }
  }
);


// --- Avisos ---

router.get('/avisos', async (req, res) => {
  const resultado = await db.query(`
    SELECT tipo, texto
    FROM aviso
    WHERE vigente = TRUE
  `);

  res.json(resultado.rows);
});

// --- Casos ---
router.put(
  '/revisor/imagenes/:id/verificacion',
  autenticar,
  requerirRol('revisor'),
  validar((b) =>
    typeof b.licencia_verificada !== 'boolean' ||
    typeof b.desidentificada_verificada !== 'boolean'
      ? 'Debes enviar ambas verificaciones como valores booleanos'
      : null
  ),
  async (req, res) => {
    const resultado = await db.query(`
      UPDATE imagen
      SET
        licencia_verificada = $1,
        desidentificada_verificada = $2
      WHERE id_imagen = $3
      RETURNING id_imagen
    `, [
      req.body.licencia_verificada,
      req.body.desidentificada_verificada,
      req.params.id
    ]);

    if (!resultado.rowCount) {
      throw new HttpError(404, 'Imagen no encontrada');
    }

    res.json({
      mensaje: 'Verificación de imagen actualizada correctamente'
    });
  }
);
// --- Revisión clínica de casos ---

router.get(
  '/revisor/casos',
  autenticar,
  requerirRol('revisor'),
  async (req, res) => {
    res.json(await CasoService.listarParaRevision());
  }
);

router.get(
  '/revisor/casos/:id',
  autenticar,
  requerirRol('revisor'),
  async (req, res) => {
    res.json(await CasoService.obtenerParaRevision(req.params.id));
  }
);
  // Asignar dificultad pedagógica al caso
  router.put(
    '/revisor/casos/:id/dificultad',
    autenticar,
    requerirRol('revisor'),
    validar((b) =>
      !['baja', 'media', 'alta'].includes(b.dificultad)
        ? 'Selecciona una dificultad válida: baja, media o alta'
        : null
    ),
    async (req, res) => {
      const resultado = await db.query(`
        UPDATE caso
        SET dificultad = $1
        WHERE id_caso = $2
          AND estado IN ('borrador', 'revisado', 'activo', 'inactivo')        RETURNING id_caso AS id, dificultad
      `, [req.body.dificultad, req.params.id]);

      if (!resultado.rows.length) {
        return res.status(404).json({
          error: 'Caso no encontrado o no disponible para clasificación'
        });
      }

      res.json({
        mensaje: 'Dificultad actualizada correctamente',
        ...resultado.rows[0]
      });
    }
  );

router.post(
  '/revisor/casos/:id/revision',
  autenticar,
  requerirRol('revisor'),
  validar((b) =>
    !['aprobado', 'observado', 'rechazado'].includes(b.resultado)
      ? 'Selecciona un resultado válido'
      : typeof b.comentario !== 'undefined' &&
        (typeof b.comentario !== 'string' || b.comentario.length > 2000)
        ? 'El comentario debe ser texto de máximo 2000 caracteres'
        : null
  ),
  async (req, res) => {
    res.json(
      await CasoService.registrarRevision(
        req.params.id,
        req.usuario.id,
        req.body.resultado,
        req.body.comentario || ''
      )
    );
  }
);

router.get('/casos', autenticar, async (req, res) => {
  res.json(await CasoService.listar());
});

router.get('/casos/:id', autenticar, async (req, res) => {
  res.json(await CasoService.obtener(req.params.id));
});

router.get('/estudiante/casos', autenticar, requerirRol('estudiante'), async (req, res) => {
  res.json(await CasoService.listar());
});

router.get('/estudiante/casos/:id', autenticar, requerirRol('estudiante'), async (req, res) => {
  res.json(await CasoService.obtener(req.params.id));
});

// --- Panel de progreso del estudiante ---

router.get(
  '/estudiante/resumen',
  autenticar,
  requerirRol('estudiante'),
  async (req, res) => {
    const idUsuario = req.usuario.id;

    const estadisticas = await db.query(`
      SELECT
        COUNT(*)::int AS casos_iniciados,
        COUNT(*) FILTER (
          WHERE estado = 'evaluada'
        )::int AS casos_evaluados,
        COUNT(*) FILTER (
          WHERE estado IN (
            'iniciada',
            'decision_registrada',
            'evaluacion_fallida'
          )
        )::int AS casos_pendientes,
        COUNT(*) FILTER (
          WHERE estado = 'evaluacion_fallida'
        )::int AS evaluaciones_fallidas
      FROM sesion
      WHERE id_usuario = $1
    `, [idUsuario]);

    const resultados = await db.query(`
      SELECT
        COUNT(*) FILTER (
          WHERE e.resultado = 'correcto'
        )::int AS correctos,
        COUNT(*) FILTER (
          WHERE e.resultado = 'parcial'
        )::int AS parciales,
        COUNT(*) FILTER (
          WHERE e.resultado = 'incorrecto'
        )::int AS incorrectos
      FROM sesion s
      LEFT JOIN evaluacion e
        ON e.id_sesion = s.id_sesion
      WHERE s.id_usuario = $1
    `, [idUsuario]);

    const historial = await db.query(`
      SELECT
        s.id_sesion AS id,
        c.id_caso AS caso_id,
        c.titulo,
        s.estado,
        s.fecha_inicio,
        s.fecha_fin,
        e.resultado
      FROM sesion s
      INNER JOIN caso c
        ON c.id_caso = s.id_caso
      LEFT JOIN evaluacion e
        ON e.id_sesion = s.id_sesion
      WHERE s.id_usuario = $1
      ORDER BY s.fecha_inicio DESC
      LIMIT 20
    `, [idUsuario]);

    res.json({
      estadisticas: estadisticas.rows[0],
      resultados: resultados.rows[0],
      historial: historial.rows
    });
  }
);

router.post(
  '/casos/:id/activar',
  autenticar,
  requerirRol('revisor'),
  async (req, res) => {
    res.json(await CasoService.activar(req.params.id));
  }
);

// Desactivar temporalmente un caso
router.post(
  '/casos/:id/desactivar',
  autenticar,
  requerirRol('revisor'),
  async (req, res) => {
    res.json(await CasoService.desactivar(req.params.id));
  }
);

// --- Sesiones ---

router.post(
  '/sesiones',
  autenticar,
  requerirRol('estudiante'),
  validar((b) =>
    !b.casoId ? 'casoId es obligatorio' : null
  ),
  limitarUso(),
  async (req, res) => {
    res.status(201).json(
      await sesiones.iniciar(
        req.usuario,
        req.body.casoId,
        req.body.avisosAceptados
      )
    );
  }
);

router.get(
  '/sesiones/:id',
  autenticar,
  async (req, res) => {
    res.json(
      await sesiones.detalle(req.params.id, req.usuario)
    );
  }
);

router.post(
  '/sesiones/:id/decision',
  autenticar,
  requerirRol('estudiante'),
  validar((b) =>
    !b.diagnostico?.trim()
      ? 'Escribe tu diagnóstico propuesto'
      : b.diagnostico.length > 200
        ? 'El diagnóstico supera los 200 caracteres'
        : null
  ),
  limitarUso(),
  async (req, res) => {
    res.json(
      await sesiones.registrarDecision(
        req.params.id,
        req.usuario,
        req.body
      )
    );
  }
);

router.post(
  '/sesiones/:id/evaluar',
  autenticar,
  requerirRol('estudiante'),
  limitarUso(10),
  async (req, res) => {
    res.json(
      await sesiones.evaluar(req.params.id, req.usuario)
    );
  }
);

// --- Revisor clínico: calificación y métricas ---

router.put(
  '/sesiones/:id/metricas',
  autenticar,
  requerirRol('revisor'),
  validar((b) =>
    [b.coherencia, b.pertinencia].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 5
    )
      ? null
      : 'Coherencia y pertinencia deben ser enteros de 0 a 5'
  ),
  async (req, res) => {
    const resultado = await db.query(`
      UPDATE metrica_sesion
      SET
        coherencia = $1,
        pertinencia = $2,
        id_revisor = $3,
        fecha_revision = CURRENT_TIMESTAMP
      WHERE id_sesion = $4
    `, [
      req.body.coherencia,
      req.body.pertinencia,
      req.usuario.id,
      req.params.id
    ]);

    if (!resultado.rowCount) {
      throw new HttpError(
        404,
        'La sesión aún no tiene métricas registradas'
      );
    }

    res.json({ ok: true });
  }
);

router.get(
  '/metricas/resumen',
  autenticar,
  requerirRol('revisor'),
  async (req, res) => {
    res.json(await CasoService.resumenMetricas());
  }
);
