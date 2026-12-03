import 'dotenv/config';
import nodemailer from 'nodemailer';

const puerto = Number(process.env.SMTP_PORT || 587);

const transportador = process.env.SMTP_USER && process.env.SMTP_PASS
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: puerto === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    })
  : null;

// --- Servicio general de envio de correos ---

async function enviarCorreo(destinatario, asunto, texto, html) {

  if (!process.env.EMAIL_FROM) {
    throw new Error('Falta configurar EMAIL_FROM');
  }

  // Envio mediante API HTTPS de Brevo para Render
  if (process.env.BREVO_API_KEY) {

    const respuesta = await fetch(
      'https://api.brevo.com/v3/smtp/email',
      {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'api-key': process.env.BREVO_API_KEY
        },
        body: JSON.stringify({
          sender: {
            name: 'DERMA-SIM',
            email: process.env.EMAIL_FROM
          },
          to: [{ email: destinatario }],
          subject: asunto,
          textContent: texto,
          htmlContent: html
        })
      }
    );

    if (!respuesta.ok) {
      throw new Error(
        `Brevo respondió HTTP ${respuesta.status}`
      );
    }

    return;
  }

  // Envio SMTP para desarrollo local
  if (!transportador) {
    throw new Error(
      'El servicio de correo no está configurado'
    );
  }

  await transportador.sendMail({
    from: process.env.EMAIL_FROM,
    to: destinatario,
    subject: asunto,
    text: texto,
    html
  });
}

// --- Recuperacion de contraseña ---

export async function enviarCorreoRecuperacion(
  destinatario,
  enlace
) {
  const asunto = 'Recuperación de contraseña - DERMA-SIM';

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

// --- Verificacion de correo para configurar el 2FA ---

export async function enviarCorreo2FA(
  destinatario,
  codigo
) {

  if (!/^\d{6}$/.test(String(codigo))) {
    throw new Error(
      'El código de verificación debe tener 6 dígitos'
    );
  }

  const asunto = 'Código de verificación - DERMA-SIM';

  const texto = `
Tu código de verificación de DERMA-SIM es:

${codigo}

Este código vence en 5 minutos.

Utiliza este código para configurar tu autenticación
de doble factor.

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
        Este código vence en <strong>5 minutos</strong>.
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