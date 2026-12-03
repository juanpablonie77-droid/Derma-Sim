<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../stores.js';

const router = useRouter();
const auth = useAuth();

const f = ref({
  nombre: '',
  correo: '',
  clave: '',
  confirmar: ''
});

const error = ref('');
const cargando = ref(false);

async function enviar() {

  if (cargando.value) return;

  error.value = '';

  // Validar nombre

  if (!f.value.nombre.trim()) {
    error.value = 'El nombre es obligatorio.';
    return;
  }

  // Validar correo electronico

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    f.value.correo.trim()
  )) {
    error.value = 'Ingresa un correo electrónico válido.';
    return;
  }

  // Validar longitud de contraseña

  if (f.value.clave.length < 8) {
    error.value =
      'La contraseña debe tener al menos 8 caracteres.';
    return;
  }

  // Confirmar contraseña

  if (f.value.clave !== f.value.confirmar) {
    error.value = 'Las contraseñas no coinciden.';
    return;
  }

  cargando.value = true;

  try {

    const resultado = await auth.registrar({
      nombre: f.value.nombre.trim(),
      correo: f.value.correo.trim().toLowerCase(),
      clave: f.value.clave
    });

    if (resultado.requiereLogin !== true) {
      throw new Error(
        'No fue posible confirmar el registro.'
      );
    }

    // Limpiar cualquier sesion anterior

    auth.salir();

    // Limpiar contraseñas del formulario

    f.value.clave = '';
    f.value.confirmar = '';

    // Redirigir al login para configurar el 2FA

    await router.replace({
      path: '/login',
      query: {
        registro: 'ok'
      }
    });

  } catch (e) {

    error.value = e.message;

  } finally {

    cargando.value = false;

  }
}
</script>

<template>
  <section class="auth">

    <!-- Presentacion -->

    <div class="hero">

      <small>LÍNEA ONCO-SIM · USC</small>

      <h1>Crea tu cuenta</h1>

      <p>
        Solo guardamos tu alias y correo institucional.
        Nunca datos de pacientes.
      </p>

    </div>

    <!-- Formulario de registro -->

    <form
      class="tarjeta"
      @submit.prevent="enviar"
    >

      <h2>Registro en DERMA-SIM</h2>

      <label>
        Nombre completo

        <input
          v-model="f.nombre"
          type="text"
          autocomplete="name"
          placeholder="Ingresa tu nombre"
          :disabled="cargando"
          required
        />
      </label>

      <label>
        Correo electrónico

        <input
          v-model="f.correo"
          type="email"
          autocomplete="email"
          placeholder="nombre@usc.edu.co"
          :disabled="cargando"
          required
        />
      </label>

      <label>
        Contraseña (mín. 8 caracteres)

        <input
          v-model="f.clave"
          type="password"
          autocomplete="new-password"
          minlength="8"
          :disabled="cargando"
          required
        />
      </label>

      <label>
        Confirmación de contraseña

        <input
          v-model="f.confirmar"
          type="password"
          autocomplete="new-password"
          minlength="8"
          :disabled="cargando"
          required
        />
      </label>

      <!-- Informacion de seguridad -->

      <div class="informacion-2fa">

        <strong>
          Autenticación de doble factor
        </strong>

        <p>
          Después de crear tu cuenta, deberás
          verificar tu correo electrónico y
          configurar Google Authenticator para
          proteger el acceso a DERMA-SIM.
        </p>

      </div>

      <!-- Mensajes de error -->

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
            ? 'Creando cuenta...'
            : 'Crear cuenta'
        }}
      </button>

      <small>

        ¿Ya tienes una cuenta?

        <router-link to="/login">
          Volver al inicio de sesión
        </router-link>

      </small>

    </form>

  </section>
</template>

<style scoped>

.informacion-2fa {
  padding: 14px;
  background: #f0f5fa;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  color: #1d4e7a;
  font-size: 13px;
  line-height: 1.6;
}

.informacion-2fa strong {
  display: block;
  margin-bottom: 6px;
}

.informacion-2fa p {
  margin: 0;
}

button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

</style>