import { defineStore } from 'pinia';
import { api } from './api.js';

// Recuperar usuario almacenado de forma segura
function cargarUsuario() {
  try {
    const token = localStorage.getItem('token');

    if (!token) {
      return null;
    }

    return JSON.parse(
      localStorage.getItem('usuario') || 'null'
    );
  } catch {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');

    return null;
  }
}

export const useAuth = defineStore('auth', {

  state: () => ({
    usuario: cargarUsuario(),
    desafio: null
  }),

  actions: {

    // --- Registro de nuevos usuarios ---

    async registrar(body) {

      return await api('/auth/registro', {
        method: 'POST',
        body
      });

    },

    // --- Primer factor: correo y contraseña ---

    async iniciarSesion(body) {

      this.salir();

      const resultado = await api('/auth/login', {
        method: 'POST',
        body
      });

      if (
        resultado.requiere2FA !== true ||
        typeof resultado.idDesafio !== 'string' ||
        !/^[a-f0-9]{64}$/.test(resultado.idDesafio)
      ) {
        throw new Error(
          'No fue posible iniciar la verificación de seguridad'
        );
      }

      // Guardar el desafio solamente en memoria
      this.desafio = resultado;

      return resultado;
    },

    // --- Reenviar codigo de correo ---

    async reenviarCorreo() {

      if (
        !this.desafio?.idDesafio ||
        !this.desafio?.requiereVerificacionCorreo
      ) {
        throw new Error(
          'No existe una verificación de correo pendiente'
        );
      }

      const resultado = await api(
        '/auth/reenviar-correo-2fa',
        {
          method: 'POST',
          body: {
            idDesafio: this.desafio.idDesafio
          }
        }
      );

      if (resultado.reenviado !== true) {
        throw new Error(
          'No fue posible reenviar el código'
        );
      }

      this.desafio = {
        ...this.desafio,
        ...resultado
      };

      return resultado;
    },

    // --- Verificar correo para configurar el 2FA ---

    async verificarCorreo(codigo) {

      if (!this.desafio?.idDesafio) {
        throw new Error(
          'La solicitud de autenticación no está disponible'
        );
      }

      const resultado = await api(
        '/auth/verificar-correo-2fa',
        {
          method: 'POST',
          body: {
            idDesafio: this.desafio.idDesafio,
            codigo: String(codigo).trim()
          }
        }
      );

      if (
        resultado.valido !== true ||
        resultado.correoVerificado !== true
      ) {
        throw new Error(
          'No fue posible verificar el correo'
        );
      }

      // Guardar temporalmente el QR y la configuracion
      this.desafio = {
        ...this.desafio,
        ...resultado
      };

      return resultado;
    },

    // --- Segundo factor: Google Authenticator ---

    async verificar2FA(codigo) {

      if (!this.desafio?.idDesafio) {
        throw new Error(
          'Inicia sesión nuevamente'
        );
      }

      const resultado = await api(
        '/auth/verificar-2fa',
        {
          method: 'POST',
          body: {
            idDesafio: this.desafio.idDesafio,
            codigo: String(codigo).trim()
          }
        }
      );

      const { token, usuario } = resultado;

      if (
        typeof token !== 'string' ||
        !token ||
        !usuario?.id ||
        !['estudiante', 'revisor'].includes(usuario.rol)
      ) {
        throw new Error(
          'No fue posible establecer la sesión'
        );
      }

      // Guardar la sesion solo despues de verificar el 2FA
      localStorage.setItem(
        'token',
        token
      );

      localStorage.setItem(
        'usuario',
        JSON.stringify(usuario)
      );

      this.usuario = usuario;

      // Eliminar informacion temporal del desafio
      this.desafio = null;

      return usuario;
    },

    // --- Cancelar autenticacion pendiente ---

    cancelarDesafio() {

      this.desafio = null;

    },

    // --- Cerrar sesion ---

    salir() {

      localStorage.removeItem('token');

      localStorage.removeItem('usuario');

      this.usuario = null;

      this.desafio = null;

    }
  }
});