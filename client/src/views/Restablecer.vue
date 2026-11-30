
<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api.js';

const route = useRoute();
const router = useRouter();

const clave = ref('');
const confirmarClave = ref('');
const error = ref('');
const mensaje = ref('');
const cargando = ref(false);

async function restablecer() {
  error.value = '';
  mensaje.value = '';

  if (clave.value.length < 8) {
    error.value = 'La contraseña debe tener al menos 8 caracteres.';
    return;
  }

  if (clave.value !== confirmarClave.value) {
    error.value = 'Las contraseñas no coinciden.';
    return;
  }

  const token = route.params.token;

  if (!token) {
    error.value = 'El enlace de recuperación no es válido.';
    return;
  }

  cargando.value = true;

  try {
    const respuesta = await api('/auth/restablecer', {
      method: 'POST',
      body: {
        token,
        clave: clave.value
      }
    });

    mensaje.value = respuesta.mensaje || 'Contraseña actualizada correctamente.';

    setTimeout(() => {
      router.push('/login');
    }, 2000);
  } catch (e) {
    error.value = e.message || 'No fue posible cambiar la contraseña.';
  } finally {
    cargando.value = false;
  }
}
</script>

<template>
  <section class="auth">
    <div class="hero">
      <small>LÍNEA ONCO-SIM · USC</small>
      <h1>Recupera tu acceso a Derma-Sim</h1>
      <p>Establece una nueva contraseña para tu cuenta.</p>
    </div>

    <form class="tarjeta" @submit.prevent="restablecer">
      <h2>Nueva contraseña</h2>

      <label>
        Nueva contraseña
        <input
          v-model="clave"
          type="password"
          placeholder="Mínimo 8 caracteres"
          minlength="8"
          required
        />
      </label>

      <label>
        Confirmar contraseña
        <input
          v-model="confirmarClave"
          type="password"
          placeholder="Repite tu contraseña"
          required
        />
      </label>

      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="mensaje">{{ mensaje }}</p>

      <button class="btn" type="submit" :disabled="cargando">
        {{ cargando ? 'Guardando...' : 'Guardar nueva contraseña' }}
      </button>

      <small>
        <router-link to="/login">Volver al inicio de sesión</router-link>
      </small>
    </form>
  </section>
</template>
