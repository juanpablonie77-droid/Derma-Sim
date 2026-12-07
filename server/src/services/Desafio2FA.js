import {
  randomBytes,
  randomInt,
  createHmac,
  timingSafeEqual
} from 'node:crypto';

import { db } from '../db.js';
import { HttpError } from '../errores.js';
import { enviarCorreo2FA } from '../correo.js';
import { Autenticacion2FA } from './Autenticacion2FA.js';

const MAX_INTENTOS = 5;

// --- Funciones auxiliares ---

function hashCodigo(idDesafio, codigo) {
  const clave = process.env.TOTP_ENCRYPTION_KEY || '';

  if (!/^[a-fA-F0-9]{64}$/.test(clave)) {
    throw new Error(
      'TOTP_ENCRYPTION_KEY no configurada correctamente'
    );
  }

  return createHmac(
    'sha256',
    Buffer.from(clave, 'hex')
  )
    .update(`correo-2fa:${idDesafio}:${codigo}`)
    .digest('hex');
}

function compararHash(a, b) {
  if (!a || !b) {
    return false;
  }

  const primero = Buffer.from(a, 'hex');
  const segundo = Buffer.from(b, 'hex');

  return primero.length === segundo.length &&
    timingSafeEqual(primero, segundo);
}

async function transaccion(operacion) {
  const conexion = await db.connect();

  try {
    await conexion.query('BEGIN');

    const resultado = await operacion(conexion);

    await conexion.query('COMMIT');

    return resultado;

  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
}

async function comprobarBloqueo(conexion, usuario) {
  if (usuario.totp_bloqueado_hasta) {

    const fechaBloqueo =
      new Date(usuario.totp_bloqueado_hasta).getTime();

    if (fechaBloqueo > Date.now()) {
      throw new HttpError(
        429,
        'Cuenta bloqueada temporalmente. Intenta mas tarde.'
      );
    }

    await conexion.query(`
      UPDATE usuario
      SET totp_intentos_fallidos = 0,
          totp_bloqueado_hasta = NULL
      WHERE id_usuario = $1
    `, [usuario.id_usuario]);

    usuario.totp_intentos_fallidos = 0;
    usuario.totp_bloqueado_hasta = null;
  }
}

async function registrarFallo(
  conexion,
  usuario,
  desafio,
  campo
) {
  const intentosDesafio = Number(desafio[campo]) + 1;

  const intentosUsuario =
    Number(usuario.totp_intentos_fallidos || 0) + 1;

  const bloqueado = intentosUsuario >= MAX_INTENTOS;

  const columna = campo === 'correo_intentos'
    ? 'correo_intentos'
    : 'intentos';

  await conexion.query(`
    UPDATE desafio_2fa
    SET ${columna} = $2,
        usado = $3
    WHERE id_desafio = $1
  `, [
    desafio.id_desafio,
    intentosDesafio,
    bloqueado || intentosDesafio >= MAX_INTENTOS
  ]);

  await conexion.query(`
    UPDATE usuario
    SET totp_intentos_fallidos = $2,
        totp_bloqueado_hasta =
          CASE
            WHEN $3::boolean
            THEN NOW() + INTERVAL '15 minutes'
            ELSE NULL
          END
    WHERE id_usuario = $1
  `, [
    usuario.id_usuario,
    intentosUsuario,
    bloqueado
  ]);

  if (bloqueado) {
    await conexion.query(`
      UPDATE desafio_2fa
      SET usado = TRUE,
          secreto_temporal = NULL,
          correo_codigo_hash = NULL
      WHERE id_usuario = $1
    `, [usuario.id_usuario]);
  }

  return {
    valido: false,
    bloqueado,
    intentosRestantes: Math.max(
      0,
      Math.min(
        MAX_INTENTOS - intentosDesafio,
        MAX_INTENTOS - intentosUsuario
      )
    )
  };
}

async function obtenerDesafio(conexion, idDesafio) {
  const referencia = await conexion.query(`
    SELECT id_usuario
    FROM desafio_2fa
    WHERE id_desafio = $1
  `, [idDesafio]);

  if (!referencia.rows.length) {
    throw new HttpError(400, 'Desafio invalido');
  }

  const usuarios = await conexion.query(`
    SELECT *
    FROM usuario
    WHERE id_usuario = $1
    FOR UPDATE
  `, [referencia.rows[0].id_usuario]);

  const usuario = usuarios.rows[0];

  if (!usuario) {
    throw new HttpError(400, 'Usuario no disponible');
  }

  await comprobarBloqueo(conexion, usuario);

  const resultado = await conexion.query(`
    SELECT *
    FROM desafio_2fa
    WHERE id_desafio = $1
      AND usado = FALSE
      AND expira_en > NOW()
      AND intentos < 5
      AND correo_intentos < 5
    FOR UPDATE
  `, [idDesafio]);

  const desafio = resultado.rows[0];

  if (!desafio) {
    throw new HttpError(
      400,
      'Desafio invalido, vencido o bloqueado'
    );
  }

  return { usuario, desafio };
}

// --- Gestor de autenticacion de doble factor ---

export class Desafio2FA {

  // Crear desafio despues de validar correo y contraseña
  static async crear(usuario) {

    const idDesafio = randomBytes(32).toString('hex');

    const requiereConfiguracion =
      !usuario.totp_habilitado;

    const codigoCorreo = requiereConfiguracion
      ? String(randomInt(0, 1000000)).padStart(6, '0')
      : null;

    const codigoHash = requiereConfiguracion
      ? hashCodigo(idDesafio, codigoCorreo)
      : null;

    await transaccion(async (conexion) => {

      const bloqueo = await conexion.query(`
        SELECT *
        FROM usuario
        WHERE id_usuario = $1
        FOR UPDATE
      `, [usuario.id_usuario]);

      const actual = bloqueo.rows[0];

      if (
        !actual ||
        actual.totp_habilitado !== usuario.totp_habilitado ||
        actual.password_hash !== usuario.password_hash ||
        actual.correo_institucional !==
          usuario.correo_institucional
      ) {
        throw new HttpError(
          409,
          'Vuelve a iniciar sesion'
        );
      }

      await comprobarBloqueo(conexion, actual);

      // Invalidar desafios anteriores
      await conexion.query(`
        UPDATE desafio_2fa
        SET usado = TRUE,
            secreto_temporal = NULL,
            correo_codigo_hash = NULL
        WHERE id_usuario = $1
          AND usado = FALSE
      `, [usuario.id_usuario]);

      // Crear nuevo desafio
      await conexion.query(`
        INSERT INTO desafio_2fa (
          id_desafio,
          id_usuario,
          correo_codigo_hash,
          correo_verificado,
          expira_en
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          NOW() + CASE
            WHEN $4::boolean THEN INTERVAL '5 minutes'
            ELSE INTERVAL '10 minutes'
          END
        )
      `, [
        idDesafio,
        usuario.id_usuario,
        codigoHash,
        !requiereConfiguracion
      ]);
    });

    // Enviar correo fuera de la transaccion
    if (requiereConfiguracion) {
      try {
        await enviarCorreo2FA(
          usuario.correo_institucional,
          codigoCorreo
        );

      } catch (error) {

        await db.query(`
          UPDATE desafio_2fa
          SET usado = TRUE,
              correo_codigo_hash = NULL,
              secreto_temporal = NULL
          WHERE id_desafio = $1
        `, [idDesafio]);

        console.error(
          'Error enviando correo 2FA:',
          error.message
        );

        throw new HttpError(
          503,
          'No fue posible enviar el codigo de verificacion'
        );
      }
    }

    return {
      requiere2FA: true,
      requiereConfiguracion,
      requiereVerificacionCorreo: requiereConfiguracion,
      idDesafio,
      expiraEnSegundos: requiereConfiguracion ? 600 : 300    };
  }


  // Reenviar codigo de verificacion de correo
  static async reenviarCorreo(
    idDesafio,
    limitarCorreoCuenta
  ) {

    const codigoCorreo =
      String(randomInt(0, 1000000)).padStart(6, '0');

    const nuevoHash = hashCodigo(
      idDesafio,
      codigoCorreo
    );

    const datos = await transaccion(async (conexion) => {

      const { usuario, desafio } =
        await obtenerDesafio(conexion, idDesafio);

      if (
        usuario.totp_habilitado ||
        desafio.correo_verificado
      ) {
        throw new HttpError(
          400,
          'Esta solicitud ya no requiere verificación de correo'
        );
      }

      // Aplicar el mismo limite utilizado durante el login
      limitarCorreoCuenta(usuario.id_usuario);

      // Invalidar el codigo anterior y conservar los intentos
      await conexion.query(`
        UPDATE desafio_2fa
        SET correo_codigo_hash = $2,
            expira_en = NOW() + INTERVAL '10 minutes'
        WHERE id_desafio = $1
      `, [
        idDesafio,
        nuevoHash
      ]);

      return {
        correo: usuario.correo_institucional,
        intentosRestantes: Math.max(
          0,
          Math.min(
            MAX_INTENTOS - Number(desafio.correo_intentos),
            MAX_INTENTOS - Number(usuario.totp_intentos_fallidos || 0)
          )
        )
      };
    });

    // Enviar el correo fuera de la transaccion
    try {

      await enviarCorreo2FA(
        datos.correo,
        codigoCorreo
      );

      console.info(
        '[2FA] Solicitud de reenvío aceptada'
      );

    } catch (error) {

      console.error(
        '[2FA] Error reenviando correo:',
        error.message
      );

      throw new HttpError(
        503,
        'No fue posible reenviar el código. Espera antes de intentarlo nuevamente.'
      );
    }

    return {
      requiere2FA: true,
      requiereConfiguracion: true,
      requiereVerificacionCorreo: true,
      idDesafio,
      reenviado: true,
      expiraEnSegundos: 600,
      reenvioEnSegundos: 60,
      intentosRestantes: datos.intentosRestantes
    };
  }



  // Verificar correo antes de mostrar el QR
  static async verificarCorreo(idDesafio, codigo) {

    if (
      typeof codigo !== 'string' ||
      !/^\d{6}$/.test(codigo)
    ) {
      throw new HttpError(
        400,
        'Ingresa un codigo de 6 digitos'
      );
    }

    return transaccion(async (conexion) => {

      const { usuario, desafio } =
        await obtenerDesafio(conexion, idDesafio);

      if (usuario.totp_habilitado) {
        throw new HttpError(
          400,
          'El autenticador ya esta configurado'
        );
      }

      if (desafio.correo_verificado) {
        throw new HttpError(
          400,
          'El correo ya fue verificado'
        );
      }

      const codigoHash = hashCodigo(
        idDesafio,
        codigo
      );

      const valido = compararHash(
        desafio.correo_codigo_hash,
        codigoHash
      );

      if (!valido) {
        return registrarFallo(
          conexion,
          usuario,
          desafio,
          'correo_intentos'
        );
      }

      // Generar secreto TOTP despues de verificar el correo
      const secretoManual =
        Autenticacion2FA.generarSecreto();

      const secretoCifrado =
        Autenticacion2FA.cifrarSecreto(secretoManual);

      const qr = await Autenticacion2FA.generarQR(
        usuario.correo_institucional,
        secretoManual
      );

      await conexion.query(`
        UPDATE desafio_2fa
        SET correo_verificado = TRUE,
            correo_codigo_hash = NULL,
            secreto_temporal = $2,
            expira_en = NOW() + INTERVAL '5 minutes'
        WHERE id_desafio = $1
      `, [
        idDesafio,
        secretoCifrado
      ]);

      return {
        valido: true,
        correoVerificado: true,
        requiere2FA: true,
        requiereConfiguracion: true,
        requiereVerificacionCorreo: false,
        idDesafio,
        qr,
        secretoManual,
        expiraEnSegundos: 300
      };
    });
  }

  // Verificar codigo de Google Authenticator
  static async verificar(idDesafio, codigo) {

    if (
      typeof codigo !== 'string' ||
      !/^\d{6}$/.test(codigo)
    ) {
      throw new HttpError(
        400,
        'Ingresa un codigo de 6 digitos'
      );
    }

    return transaccion(async (conexion) => {

      const { usuario, desafio } =
        await obtenerDesafio(conexion, idDesafio);

      const requiereConfiguracion =
        !usuario.totp_habilitado;

      if (
        requiereConfiguracion &&
        !desafio.correo_verificado
      ) {
        throw new HttpError(
          403,
          'Primero debes verificar tu correo'
        );
      }

      const secretoCifrado = requiereConfiguracion
        ? desafio.secreto_temporal
        : usuario.totp_secreto;

      if (!secretoCifrado) {
        throw new HttpError(
          400,
          'Configuracion 2FA no disponible'
        );
      }

      const secreto =
        Autenticacion2FA.descifrarSecreto(
          secretoCifrado
        );

      const periodo =
        Autenticacion2FA.verificarCodigo(
          codigo,
          secreto
        );

      // Impedir reutilizacion de codigos TOTP
      const reutilizado =
        periodo !== null &&
        usuario.totp_ultimo_periodo !== null &&
        periodo <= Number(usuario.totp_ultimo_periodo);

      if (periodo === null || reutilizado) {

        return registrarFallo(
          conexion,
          usuario,
          desafio,
          'intentos'
        );
      }

      // Activar 2FA y registrar el ultimo periodo utilizado
      await conexion.query(`
        UPDATE usuario
        SET totp_secreto = $2,
            totp_habilitado = TRUE,
            totp_ultimo_periodo = $3,
            totp_intentos_fallidos = 0,
            totp_bloqueado_hasta = NULL
        WHERE id_usuario = $1
      `, [
        usuario.id_usuario,
        secretoCifrado,
        periodo
      ]);

      // Invalidar todos los desafios del usuario
      await conexion.query(`
        UPDATE desafio_2fa
        SET usado = TRUE,
            secreto_temporal = NULL,
            correo_codigo_hash = NULL
        WHERE id_usuario = $1
      `, [usuario.id_usuario]);

      return {
        valido: true,
        usuario: {
          id_usuario: usuario.id_usuario,
          nombre_visible: usuario.nombre_visible,
          correo_institucional:
            usuario.correo_institucional,
          rol: usuario.rol,
          totp_habilitado: true
        }
      };
    });
  }
}