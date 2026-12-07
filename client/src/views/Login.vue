<script setup>
import { ref, computed, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuth } from '../stores.js';

const router = useRouter();
const route = useRoute();
const auth = useAuth();

const f = ref({
  correo: '',
  clave: ''
});

const etapa = ref('login');
const codigo = ref('');
const error = ref('');
const cargando = ref(false);
const intentosRestantes = ref(null);

const mensaje = ref(
  route.query.registro === 'ok'
    ? 'Cuenta creada correctamente. Inicia sesión.'
    : ''
);

const segundosRestantes = ref(0);

const segundosReenvio = ref(0);
const reenviando = ref(false);

let temporizadorReenvio = null;

let temporizador = null;

const desafio = computed(() => auth.desafio);

const tiempoRestante = computed(() => {
  const minutos = Math.floor(
    segundosRestantes.value / 60
  );

  const segundos = segundosRestantes.value % 60;

  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
});

function detenerTemporizador() {
  if (temporizador !== null) {
    clearInterval(temporizador);
    temporizador = null;
  }
}

function iniciarTemporizador(segundos = 300) {
  detenerTemporizador();

  const vencimiento =
    Date.now() + segundos * 1000;

  segundosRestantes.value = segundos;

  temporizador = setInterval(() => {
    segundosRestantes.value = Math.max(
      0,
      Math.ceil((vencimiento - Date.now()) / 1000)
    );

    if (segundosRestantes.value === 0) {
      detenerTemporizador();
      auth.cancelarDesafio();

      etapa.value = 'login';
      codigo.value = '';
      f.value.clave = '';
      mensaje.value = '';

      error.value =
        'La verificación ha expirado. Inicia sesión nuevamente.';
    }
  }, 1000);
}

function limpiarMensajes() {
  error.value = '';
  mensaje.value = '';
  intentosRestantes.value = null;
}

function manejarError(e) {
  error.value = e.message;

  if (typeof e.intentosRestantes === 'number') {
    intentosRestantes.value =
      e.intentosRestantes;
  }

  if (e.bloqueado) {
    detenerTemporizador();
    auth.cancelarDesafio();

    etapa.value = 'login';
    codigo.value = '';
    f.value.clave = '';
  }
}

function detenerTemporizadorReenvio() {

  if (temporizadorReenvio !== null) {
    clearInterval(temporizadorReenvio);
    temporizadorReenvio = null;
  }

  segundosReenvio.value = 0;
}

function iniciarTemporizadorReenvio(segundos = 60) {

  detenerTemporizadorReenvio();

  const vencimiento =
    Date.now() + segundos * 1000;

  segundosReenvio.value = segundos;

  temporizadorReenvio = setInterval(() => {

    segundosReenvio.value = Math.max(
      0,
      Math.ceil((vencimiento - Date.now()) / 1000)
    );

    if (segundosReenvio.value === 0) {
      detenerTemporizadorReenvio();
    }

  }, 1000);
}

async function reenviarCodigo() {

  if (
    cargando.value ||
    reenviando.value ||
    segundosReenvio.value > 0 ||
    etapa.value !== 'correo'
  ) {
    return;
  }

  limpiarMensajes();

  reenviando.value = true;
  cargando.value = true;

  try {

    const resultado =
      await auth.reenviarCorreo();

    codigo.value = '';

    mensaje.value =
      'Enviamos un nuevo código a tu correo. Utiliza únicamente el código más reciente.';

    intentosRestantes.value =
      resultado.intentosRestantes ?? null;

    iniciarTemporizador(
      resultado.expiraEnSegundos || 600
    );

    iniciarTemporizadorReenvio(
      resultado.reenvioEnSegundos || 60
    );

  } catch (e) {

    manejarError(e);

    iniciarTemporizadorReenvio(60);

  } finally {

    reenviando.value = false;
    cargando.value = false;

  }
}

// --- Primer factor ---

async function iniciarSesion() {
  if (cargando.value) return;

  limpiarMensajes();
  cargando.value = true;

  try {
    const resultado =
      await auth.iniciarSesion({
        correo: f.value.correo.trim(),
        clave: f.value.clave
      });

    f.value.clave = '';
    codigo.value = '';

    if (resultado.requiereVerificacionCorreo) {
  etapa.value = 'correo';

  iniciarTemporizadorReenvio(60);

      mensaje.value =
        'Enviamos un código de seguridad a tu correo electrónico.';
    } else {
      etapa.value = 'totp';

      mensaje.value =
        'Ingresa el código de tu aplicación de autenticación.';
    }

    iniciarTemporizador(
      resultado.expiraEnSegundos || 300
    );

  } catch (e) {
    manejarError(e);
  } finally {
    cargando.value = false;
  }
}

// --- Verificacion del correo ---

async function verificarCorreo() {
  if (cargando.value) return;

  limpiarMensajes();

  if (!/^\d{6}$/.test(codigo.value)) {
    error.value = 'Ingresa un código de 6 dígitos.';
    return;
  }

  cargando.value = true;

  try {
    const resultado =
      await auth.verificarCorreo(codigo.value);

    codigo.value = '';
    etapa.value = 'totp';
    detenerTemporizadorReenvio();
    mensaje.value =
      'Correo verificado. Ahora configura Google Authenticator.';

    iniciarTemporizador(
      resultado.expiraEnSegundos || 300
    );

  } catch (e) {
    manejarError(e);
  } finally {
    cargando.value = false;
  }
}

// --- Segundo factor TOTP ---

async function verificar2FA() {
  if (cargando.value) return;

  limpiarMensajes();

  if (!/^\d{6}$/.test(codigo.value)) {
    error.value = 'Ingresa un código de 6 dígitos.';
    return;
  }

  cargando.value = true;

  try {
    const usuario =
      await auth.verificar2FA(codigo.value);

    detenerTemporizador();

    codigo.value = '';
    f.value.clave = '';

    if (usuario.rol === 'revisor') {
      await router.replace('/revisor');
    } else {
      await router.replace('/casos');
    }

  } catch (e) {
    manejarError(e);
  } finally {
    cargando.value = false;
  }
}

// --- Cancelar autenticacion ---

function volverAlLogin() {
  if (cargando.value) return;

  detenerTemporizador();
  detenerTemporizadorReenvio();
  auth.cancelarDesafio();

  etapa.value = 'login';
  codigo.value = '';
  f.value.clave = '';

  limpiarMensajes();
}

onUnmounted(() => {
  detenerTemporizador();
  detenerTemporizadorReenvio();
  auth.cancelarDesafio();
});
</script>

<template>
  <section class="auth">

    <!-- Presentacion de DERMA-SIM -->

    <div class="hero">
      <small>LÍNEA ONCO-SIM · USC</small>

      <h1>
        Entrena tu mirada.
        Fortalece tu razonamiento.
      </h1>

      <p>
        Practica con casos dermatológicos,
        formula hipótesis y recibe
        retroalimentación educativa de
        un tutor de IA.
      </p>
    </div>

    <!-- ETAPA 1: LOGIN -->

    <form
      v-if="etapa === 'login'"
      class="tarjeta"
      @submit.prevent="iniciarSesion"
    >
      <h2>Bienvenido a Derma-Sim</h2>

      <p class="seguridad-info">
        Tu cuenta está protegida mediante
        autenticación de doble factor.
      </p>

      <label>
        Correo electrónico

        <input
          v-model="f.correo"
          type="email"
          placeholder="nombre@usc.edu.co"
          autocomplete="username"
          :disabled="cargando"
          required
        />
      </label>

      <label>
        Contraseña

        <input
          v-model="f.clave"
          type="password"
          autocomplete="current-password"
          :disabled="cargando"
          required
        />
      </label>

      <div class="opciones-login">
        <router-link to="/recuperar">
          ¿Olvidaste tu contraseña?
        </router-link>
      </div>

      <p
        v-if="mensaje"
        class="mensaje-seguridad"
        role="status"
      >
        {{ mensaje }}
      </p>

      <p
        v-if="error"
        class="err"
        role="alert"
      >
        {{ error }}
      </p>

      <button
        class="btn"
        type="submit"
        :disabled="cargando"
      >
        {{
          cargando
            ? 'Verificando credenciales...'
            : 'Iniciar sesión'
        }}
      </button>

      <small>
        ¿No tienes cuenta?

        <router-link to="/registro">
          Crear cuenta
        </router-link>
      </small>

    </form>

    <!-- ETAPA 2: VERIFICAR CORREO -->

    <form
      v-else-if="etapa === 'correo'"
      class="tarjeta"
      @submit.prevent="verificarCorreo"
    >

      <span class="etiqueta-seguridad">
        CONFIGURACIÓN DE SEGURIDAD
      </span>

      <h2>Verifica tu correo</h2>

      <p>
        Ingresa el código de 6 dígitos
        que enviamos a:
      </p>

      <strong class="correo-verificacion">
        {{ f.correo }}
      </strong>

      <label>
        Código de verificación

        <input
          v-model="codigo"
          class="codigo-seguridad"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          pattern="[0-9]{6}"
          placeholder="000000"
          :disabled="cargando"
          required
        />
      </label>

      <p class="temporizador">
        Tiempo restante:
        <strong>{{ tiempoRestante }}</strong>
      </p>

      <p
        v-if="mensaje"
        class="mensaje-seguridad"
        role="status"
      >
        {{ mensaje }}
      </p>

      <p
        v-if="error"
        class="err"
        role="alert"
      >
        {{ error }}
      </p>

      <p
        v-if="intentosRestantes !== null"
        class="intentos-seguridad"
      >
        Intentos restantes:
        {{ intentosRestantes }}
      </p>

      <button
        class="btn"
        type="submit"
        :disabled="cargando"
      >
        {{
          cargando
            ? 'Verificando correo...'
            : 'Verificar correo'
        }}
      </button>
<p class="ayuda-reenvio">
  ¿No recibiste el código?
  Revisa tu bandeja de spam o correo no deseado.
</p>

<button
  class="btn-secundario-2fa"
  type="button"
  :disabled="
    cargando ||
    reenviando ||
    segundosReenvio > 0
  "
  @click="reenviarCodigo"
>
  {{
    reenviando
      ? 'Enviando nuevo código...'
      : segundosReenvio > 0
        ? `Reenviar código (${segundosReenvio} s)`
        : 'Reenviar código'
  }}
</button>
      <button
        class="btn-secundario-2fa"
        type="button"
        :disabled="cargando"
        @click="volverAlLogin"
      >
        Volver al inicio de sesión
      </button>

    </form>

    <!-- ETAPA 3: GOOGLE AUTHENTICATOR -->

    <form
      v-else-if="etapa === 'totp'"
      class="tarjeta"
      @submit.prevent="verificar2FA"
    >

      <span class="etiqueta-seguridad">
        AUTENTICACIÓN DE DOBLE FACTOR
      </span>

      <h2>
        {{
          desafio?.requiereConfiguracion
            ? 'Configura tu autenticador'
            : 'Verificación de seguridad'
        }}
      </h2>

      <!-- Configuracion inicial -->

      <div
        v-if="desafio?.requiereConfiguracion"
        class="configuracion-2fa"
      >

        <p>
          Vincula tu cuenta de DERMA-SIM
          con Google Authenticator.
        </p>

        <ol class="instrucciones-2fa">
          <li>
            Abre Google Authenticator
            en tu teléfono.
          </li>

          <li>
            Pulsa el botón para agregar
            una cuenta.
          </li>

          <li>
            Escanea el siguiente código QR.
          </li>

          <li>
            Ingresa el código de 6 dígitos
            generado por la aplicación.
          </li>
        </ol>

        <div
          v-if="desafio?.qr"
          class="contenedor-qr"
        >
          <img
            :src="desafio.qr"
            alt="Código QR de configuración 2FA"
            class="qr-autenticador"
          />
        </div>

        <details v-if="desafio?.secretoManual">
          <summary>
            ¿No puedes escanear el código QR?
          </summary>

          <p>
            Introduce manualmente esta clave
            en tu aplicación de autenticación
            y selecciona la opción basada en tiempo:
          </p>

          <div class="secreto-manual">
            {{ desafio.secretoManual }}
          </div>
        </details>

        <p class="aviso-seguridad">
          No compartas el código QR ni la
          clave de configuración con nadie.
        </p>

      </div>

      <!-- Inicio de sesion habitual -->

      <p v-else>
        Abre Google Authenticator e ingresa
        el código correspondiente a DERMA-SIM.
      </p>

      <label>
        Código de autenticación

        <input
          v-model="codigo"
          class="codigo-seguridad"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          pattern="[0-9]{6}"
          placeholder="000000"
          :disabled="cargando"
          required
        />
      </label>

      <p class="temporizador">
        Tiempo restante de la solicitud:
        <strong>{{ tiempoRestante }}</strong>
      </p>

      <p
        v-if="mensaje"
        class="mensaje-seguridad"
        role="status"
      >
        {{ mensaje }}
      </p>

      <p
        v-if="error"
        class="err"
        role="alert"
      >
        {{ error }}
      </p>

      <p
        v-if="intentosRestantes !== null"
        class="intentos-seguridad"
      >
        Intentos restantes:
        {{ intentosRestantes }}
      </p>

      <button
        class="btn"
        type="submit"
        :disabled="cargando"
      >
        {{
          cargando
            ? 'Verificando autenticación...'
            : 'Verificar e ingresar'
        }}
      </button>

      <button
        class="btn-secundario-2fa"
        type="button"
        :disabled="cargando"
        @click="volverAlLogin"
      >
        Cancelar y volver
      </button>

    </form>

  </section>
</template>

<style scoped>
.seguridad-info {
  font-size: 13px;
  color: #64748b;
  line-height: 1.5;
}

.etiqueta-seguridad {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
  color: #1d4e7a;
}

.codigo-seguridad {
  text-align: center;
  font-size: 26px;
  letter-spacing: 8px;
  font-weight: 600;
}

.correo-verificacion {
  overflow-wrap: anywhere;
  color: #1d4e7a;
}

.temporizador {
  font-size: 13px;
  text-align: center;
  color: #64748b;
}

.mensaje-seguridad {
  padding: 12px;
  border: 1px solid #bbf7d0;
  background: #f0fdf4;
  color: #166534;
  border-radius: 8px;
  font-size: 13px;
}

.intentos-seguridad {
  font-size: 13px;
  color: #b45309;
}

.contenedor-qr {
  display: flex;
  justify-content: center;
  margin: 16px 0;
}

.qr-autenticador {
  width: 220px;
  max-width: 100%;
  height: auto;
  padding: 8px;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}

.instrucciones-2fa {
  padding-left: 22px;
  font-size: 14px;
  line-height: 1.8;
}

.secreto-manual {
  font-family: monospace;
  overflow-wrap: anywhere;
  padding: 12px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  text-align: center;
}

.aviso-seguridad {
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
  padding: 10px;
  font-size: 12px;
}

.btn-secundario-2fa {
  width: 100%;
  padding: 12px;
  border: 1px solid #cbd5e1;
  background: transparent;
  color: #1d4e7a;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

details {
  margin: 12px 0;
  font-size: 13px;
}

summary {
  cursor: pointer;
  color: #1d4e7a;
}

.ayuda-reenvio {
  font-size: 13px;
  color: #64748b;
  text-align: center;
  line-height: 1.5;
  margin: 8px 0;
}

</style>