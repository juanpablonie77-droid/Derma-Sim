import 'dotenv/config';
import {
  randomBytes,
  createCipheriv,
  createDecipheriv
} from 'node:crypto';

import { authenticator } from 'otplib';
import QRCode from 'qrcode';

const ALGORITMO = 'aes-256-gcm';

function obtenerClave() {
  const clave = process.env.TOTP_ENCRYPTION_KEY || '';

  if (!/^[a-fA-F0-9]{64}$/.test(clave)) {
    throw new Error(
      'TOTP_ENCRYPTION_KEY no esta configurada correctamente'
    );
  }

  return Buffer.from(clave, 'hex');
}

authenticator.options = {
  digits: 6,
  step: 30,
  window: 1
};

export class Autenticacion2FA {

  static generarSecreto() {
    return authenticator.generateSecret(20);
  }

  static cifrarSecreto(secreto) {
    const iv = randomBytes(12);

    const cipher = createCipheriv(
      ALGORITMO,
      obtenerClave(),
      iv
    );

    const cifrado = Buffer.concat([
      cipher.update(secreto, 'utf8'),
      cipher.final()
    ]);

    const etiqueta = cipher.getAuthTag();

    return [
      iv.toString('hex'),
      etiqueta.toString('hex'),
      cifrado.toString('hex')
    ].join(':');
  }

  static descifrarSecreto(valor) {
    const [iv, etiqueta, cifrado] = valor.split(':');

    const decipher = createDecipheriv(
      ALGORITMO,
      obtenerClave(),
      Buffer.from(iv, 'hex')
    );

    decipher.setAuthTag(
      Buffer.from(etiqueta, 'hex')
    );

    return Buffer.concat([
      decipher.update(Buffer.from(cifrado, 'hex')),
      decipher.final()
    ]).toString('utf8');
  }

  static async generarQR(correo, secreto) {
    const uri = authenticator.keyuri(
      correo,
      'DERMA-SIM',
      secreto
    );

    return QRCode.toDataURL(uri, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M'
    });
  }

  static verificarCodigo(codigo, secreto) {
    if (!/^\d{6}$/.test(String(codigo))) {
      return null;
    }

    const ahora = Date.now();

    const instancia = authenticator.clone({
      epoch: ahora
    });

    const diferencia = instancia.checkDelta(
      String(codigo),
      secreto
    );

    if (diferencia === null) {
      return null;
    }

    return Math.floor(ahora / 30000) + diferencia;
  }
}