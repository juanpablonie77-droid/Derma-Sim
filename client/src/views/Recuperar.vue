
<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';

const router = useRouter();
const correo = ref('');
const error = ref('');
const cargando = ref(false);

async function enviar() {
  error.value = '';
  cargando.value = true;

  try {
    await api('/auth/recuperar', {
      method: 'POST',
      body: { correo: correo.value }
    });

    router.push('/recuperacion-enviada');
  } catch (e) {
    error.value = e.message || 'No fue posible procesar la solicitud.';
  } finally {
    cargando.value = false;
  }
}
</script>

<template>
  <section class="auth">
    <div class="hero">
      <small>LÍNEA ONCO-SIM · USC</small>
      <h1>Recupera el acceso a tu cuenta</h1>
      <p>
        Ingresa tu correo institucional para solicitar
        instrucciones de recuperación de contraseña.
      </p>
    </div>

    <form class="tarjeta" @submit.prevent="enviar">
      <h2>¿Olvidaste tu contraseña?</h2>

      <p class="sub">
        Escribe el correo electrónico asociado a tu cuenta.
      </p>

      <label>
        Correo electrónico
        <input
          v-model="correo"
          type="email"
          placeholder="nombre@usc.edu.co"
          required
        />
      </label>

      <p v-if="error" class="err">{{ error }}</p>

      <button class="btn" type="submit" :disabled="cargando">
        {{ cargando ? 'Enviando...' : 'Solicitar recuperación' }}
      </button>

      <small>
        <router-link to="/login">Volver al inicio de sesión</router-link>
      </small>
    </form>
  </section>
</template>

