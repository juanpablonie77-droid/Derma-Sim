
import 'dotenv/config';
import nodemailer from 'nodemailer';

const puerto = Number(process.env.SMTP_PORT || 587);
const TIEMPO_MAXIMO_CORREO = 30000;

const transportador =
  process.env.SMTP_USER && process.env.SMTP_PASS
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: puerto,
        secure: puerto === 465,
        connectionTimeout: TIEMPO_MAXIMO_CORREO,
        greetingTimeout: TIEMPO_MAXIMO_CORREO,
        socketTimeout: TIEMPO_MAXIMO_CORREO,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      })
    : null;

// ==================================================
// SERVICIO GENERAL DE ENVIO DE CORREOS
// ==================================================

async function enviarCorreo(
  destinatario,
  asunto,
  texto,
  html
) {

  const inicio = Date.now();

  const remitente =
    process.env.EMAIL_FROM?.trim();

  const claveBrevo =
    process.env.BREVO_API_KEY?.trim();

  if (!remitente) {
    console.error('[CORREO] Falta configurar EMAIL_FROM');

    throw new Error(
      'Falta configurar EMAIL_FROM'
    );
  }

  // ==================================================
  // ENVIO MEDIANTE API HTTPS DE BREVO PARA RENDER
  // ==================================================

  if (claveBrevo) {

    console.info('[BREVO] Iniciando envío', {
      asunto,
      fecha: new Date().toISOString()
    });

    let respuesta;

    try {

      respuesta = await fetch(
        'https://api.brevo.com/v3/smtp/email',
        {
          method: 'POST',

          signal: AbortSignal.timeout(
            TIEMPO_MAXIMO_CORREO
          ),

          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            'api-key': claveBrevo
          },

          body: JSON.stringify({
            sender: {
              name: 'DERMA-SIM',
              email: remitente
            },

            to: [
              {
                email: destinatario
              }
            ],

            subject: asunto,
            textContent: texto,
            htmlContent: html
          })
        }
      );

    } catch (error) {

      const tiempoMs = Date.now() - inicio;

      if (
        error.name === 'TimeoutError' ||
        error.name === 'AbortError'
      ) {

        console.error(
          '[BREVO] Tiempo de conexión agotado',
          {
            tiempoMs,
            fecha: new Date().toISOString()
          }
        );

        throw new Error(
          'El servicio de correo tardó demasiado en responder'
        );
      }

      console.error(
        '[BREVO] Error de conexión',
        {
          tipo: error.name,
          codigo: error.cause?.code || 'desconocido',
          tiempoMs,
          fecha: new Date().toISOString()
        }
      );

      throw new Error(
        'No fue posible conectar con Brevo'
      );
    }

    // Leer respuesta sin registrar datos sensibles

    const resultado = await respuesta.json()
      .catch(() => ({}));

    const tiempoMs = Date.now() - inicio;

    // ==================================================
    // MANEJO DE ERRORES DE BREVO
    // ==================================================

    if (!respuesta.ok) {

      console.error('[BREVO] Error de envío', {
        estado: respuesta.status,
        codigo: resultado.code || 'desconocido',
        tiempoMs,
        fecha: new Date().toISOString()
      });

      switch (respuesta.status) {

        case 400:

          console.error(
            '[BREVO] Revisar remitente y parámetros del correo'
          );

          break;

        case 401:

          console.error(
            '[BREVO] Revisar API Key y restricciones de acceso'
          );

          break;

        case 403:

          console.error(
            '[BREVO] Revisar permisos y restricciones de IP'
          );

          break;

        case 429:

          console.error(
            '[BREVO] Límite de solicitudes alcanzado'
          );

          break;

        default:

          console.error(
            '[BREVO] El proveedor no pudo procesar la solicitud'
          );
      }

      throw new Error(
        `Brevo respondió HTTP ${respuesta.status}`
      );
    }

    // ==================================================
    // CORREO ACEPTADO CORRECTAMENTE
    // ==================================================

    console.info('[BREVO] Correo aceptado', {
      estado: respuesta.status,
      messageId:
        resultado.messageId || 'no disponible',
      tiempoMs,
      fecha: new Date().toISOString()
    });

    return;
  }

  // ==================================================
  // ENVIO SMTP PARA DESARROLLO LOCAL
  // ==================================================

  if (!transportador) {

    console.error(
      '[CORREO] No existe un proveedor configurado'
    );

    throw new Error(
      'El servicio de correo no está configurado'
    );
  }

  console.info('[SMTP] Iniciando envío', {
    asunto,
    fecha: new Date().toISOString()
  });

  try {

    const resultado = await transportador.sendMail({
      from: remitente,
      to: destinatario,
      subject: asunto,
      text: texto,
      html
    });

    console.info('[SMTP] Correo aceptado', {
      messageId:
        resultado.messageId || 'no disponible',
      tiempoMs: Date.now() - inicio,
      fecha: new Date().toISOString()
    });

  } catch (error) {

    console.error('[SMTP] Error de envío', {
      codigo: error.code || 'desconocido',
      tiempoMs: Date.now() - inicio,
      fecha: new Date().toISOString()
    });

    throw new Error(
      'No fue posible enviar el correo mediante SMTP'
    );
  }
}

// ==================================================
// RECUPERACION DE CONTRASEÑA
// ==================================================

export async function enviarCorreoRecuperacion(
  destinatario,
  enlace
) {

  const asunto =
    'Recuperación de contraseña - DERMA-SIM';

  const texto = `
Recibimos una solicitud para restablecer tu contraseña de DERMA-SIM.

Abre este enlace para continuar:
${enlace}

Si no solicitaste este cambio, ignora este mensaje.
  `;

  const html = `
    <div style="
      font-family:Arial,sans-serif;
      max-width:600px;
      margin:auto;
    ">

      <h2 style="color:#1d4e7a;">
        DERMA-SIM
      </h2>

      <h3>Recuperación de contraseña</h3>

      <p>
        Recibimos una solicitud para restablecer
        tu contraseña de DERMA-SIM.
      </p>

      <p>
        <a href="${enlace}"
           style="
             background:#1d4e7a;
             color:white;
             padding:12px 20px;
             text-decoration:none;
             border-radius:6px;
             display:inline-block;
           ">
          Restablecer contraseña
        </a>
      </p>

      <p>
        Si no solicitaste este cambio,
        ignora este mensaje.
      </p>

      <hr>

      <p style="color:#777;font-size:12px;">
        DERMA-SIM - Plataforma educativa de dermatología.
      </p>

    </div>
  `;

  await enviarCorreo(
    destinatario,
    asunto,
    texto,
    html
  );
}

// ==================================================
// VERIFICACION DE CORREO PARA CONFIGURAR EL 2FA
// ==================================================

export async function enviarCorreo2FA(
  destinatario,
  codigo
) {

  if (!/^\d{6}$/.test(String(codigo))) {

    throw new Error(
      'El código de verificación debe tener 6 dígitos'
    );
  }

  const asunto =
    'Código de verificación - DERMA-SIM';

  const texto = `
Tu código de verificación de DERMA-SIM es:

${codigo}

Este código vence en 10 minutos.

Utiliza este código para configurar tu autenticación
de doble factor.

Si solicitaste varios códigos, utiliza únicamente
el código correspondiente a tu solicitud más reciente.

No compartas este código con nadie.

Si no solicitaste esta verificación, ignora este mensaje.
  `;

  const html = `
    <div style="
      font-family:Arial,sans-serif;
      max-width:600px;
      margin:auto;
    ">

      <h2 style="color:#1d4e7a;">
        DERMA-SIM
      </h2>

      <h3>Verificación de seguridad</h3>

      <p>
        Utiliza el siguiente código para configurar
        tu autenticación de doble factor.
      </p>

      <div style="
        background:#f0f5fa;
        padding:20px;
        text-align:center;
        font-size:32px;
        font-weight:bold;
        letter-spacing:8px;
        border-radius:8px;
        color:#1d4e7a;
      ">
        ${codigo}
      </div>

      <p>
        Este código vence en
        <strong>10 minutos</strong>.
      </p>

      <p style="
        background:#fff7ed;
        border:1px solid #fed7aa;
        padding:12px;
        border-radius:8px;
        color:#9a3412;
        font-size:13px;
      ">
        Si solicitaste varios códigos, utiliza únicamente
        el código correspondiente a tu solicitud más reciente.
      </p>

      <p>
        No compartas este código con nadie.
      </p>

      <p>
        Si no solicitaste esta verificación,
        ignora este mensaje.
      </p>

      <hr>

      <p style="color:#777;font-size:12px;">
        DERMA-SIM - Plataforma educativa de dermatología.
      </p>

    </div>
  `;

  await enviarCorreo(
    destinatario,
    asunto,
    texto,
    html
  );
}
