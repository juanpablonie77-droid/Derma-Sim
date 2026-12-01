<script setup>
import { useRouter } from 'vue-router';
import { useAuth } from './stores.js';
const auth = useAuth(), router = useRouter();
const salir = () => { auth.salir(); router.push('/login'); };
</script>
<template>
  <header class="top">
    <router-link to="/casos" class="marca"><span class="marca-simbolo" aria-hidden="true">DS</span><span><b>Derma-Sim</b><small>Línea ONCO-SIM · USC</small></span></router-link>
    <div v-if="auth.usuario" class="usr">

  <router-link
    v-if="auth.usuario.rol === 'revisor'"
    to="/revisor"
    class="btn"
  >
    Panel de revisión
  </router-link>

<span class="nombre-usuario">{{ auth.usuario.nombre }}</span>
<router-link v-if="auth.usuario.rol === 'estudiante'" to="/estudiante" class="btn nav-link">Mi progreso</router-link>

<router-link
  v-if="['estudiante', 'revisor'].includes(auth.usuario.rol)"
  to="/perfil"
  class="btn"
>
  Mi perfil
</router-link>

<router-link
  v-if="auth.usuario.rol === 'estudiante'"
  to="/tutor"
  class="btn"
>
  Tutor IA
</router-link>
<button class="btn sec" @click="salir">
  Cerrar sesión
</button>

</div>
  </header>
  <div class="aviso">Aplicativo con fines exclusivamente educativos. No sustituye el criterio clínico ni emite diagnósticos reales.</div>
  <main class="app-contenido"><router-view /></main>
  <footer>USC · Formación en razonamiento clínico dermatológico · Casos ficticios o de fuentes públicas desidentificadas</footer>
</template>
