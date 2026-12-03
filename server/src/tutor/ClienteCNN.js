
import { ErrorIANoDisponible } from '../errores.js';

export class ClienteCNN {
  constructor({
    url = process.env.CNN_SERVICE_URL || 'http://127.0.0.1:8000',
    timeoutMs = Number(process.env.CNN_TIMEOUT_MS) || 30000
  } = {}) {
    this.url = url.replace(/\/$/, '');
    this.baseImagenes = process.env.INTERNAL_IMAGE_URL ||
      `http://127.0.0.1:${process.env.PORT || 3000}`;
    this.timeoutMs = timeoutMs;
  }

  async predecir(rutaImagen) {
    try {
      if (
        !rutaImagen ||
        !rutaImagen.startsWith('/imagenes/') ||
        rutaImagen.includes('..')
      ) {
        throw new Error('Ruta de imagen no válida');
      }

      const respuestaImagen = await fetch(
        `${this.baseImagenes}${rutaImagen}`,
        {
          signal: AbortSignal.timeout(this.timeoutMs)
        }
      );

      if (!respuestaImagen.ok) {
        throw new Error('No se pudo recuperar la imagen clínica');
      }

      const contenido = await respuestaImagen.arrayBuffer();

      const formulario = new FormData();

      formulario.append(
        'archivo',
        new Blob([contenido], {
          type: respuestaImagen.headers.get('content-type') || 'image/jpeg'
        }),
        'imagen.jpg'
      );

      const respuesta = await fetch(
        `${this.url}/predict`,
        {
          method: 'POST',
          body: formulario,
          signal: AbortSignal.timeout(this.timeoutMs)
        }
      );

      if (!respuesta.ok) {
        throw new Error(`CNN HTTP ${respuesta.status}`);
      }

      const resultado = await respuesta.json();

      if (
        resultado.exito !== true ||
        !resultado.prediccion ||
        !resultado.probabilidades ||
        resultado.numero_clases !== 7
      ) {
        throw new Error('Respuesta inválida de la CNN');
      }

      return resultado;

    } catch (error) {
      throw new ErrorIANoDisponible(
        error.message,
        error.name === 'TimeoutError'
          ? 'tiempo_agotado'
          : 'error'
      );
    }
  }
}
