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

export async function enviarCorreoRecuperacion(destinatario, enlace) {
  const asunto = 'Recuperación de contraseña - Derma-Sim';

  const texto = `
Recibimos una solicitud para restablecer tu contraseña de Derma-Sim.

Abre este enlace para continuar:
${enlace}

Si no solicitaste este cambio, ignora este mensaje.
  `;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
      <h2>Recuperación de contraseña</h2>
      <p>Recibimos una solicitud para restablecer tu contraseña de Derma-Sim.</p>
      <p>
        <a href="${enlace}"
           style="background:#1d4e7a;color:white;padding:12px 20px;text-decoration:none;border-radius:6px;">
          Restablecer contraseña
        </a>
      </p>
      <p>Si no solicitaste este cambio, ignora este mensaje.</p>
    </div>
  `;

  // Envío mediante API HTTPS para producción en Render
  if (process.env.BREVO_API_KEY) {
    if (!process.env.EMAIL_FROM) {
      throw new Error('Falta configurar EMAIL_FROM');
    }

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

  // Envío SMTP para desarrollo local
  if (!transportador || !process.env.EMAIL_FROM) {
    throw new Error('El servicio de correo no está configurado');
  }

  await transportador.sendMail({
    from: process.env.EMAIL_FROM,
    to: destinatario,
    subject: asunto,
    text: texto,
    html
  });
}