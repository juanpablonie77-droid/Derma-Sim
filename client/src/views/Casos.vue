<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../api.js';
import Pasos from '../components/Pasos.vue';

const casos = ref([]);
const error = ref('');
const cargando = ref(true);
const filtroActivo = ref('todos');

const filtros = [
  { id: 'todos', nombre: 'Todos los casos' },
  { id: 'baja', nombre: 'Básico' },
  { id: 'media', nombre: 'Intermedio' },
  { id: 'alta', nombre: 'Avanzado' }
];

const casosFiltrados = computed(() => {
  if (filtroActivo.value === 'todos') return casos.value;

  return casos.value.filter(
    caso => caso.dificultad === filtroActivo.value
  );
});

const nombreDificultad = (dificultad) => {
  const nombres = {
    baja: 'Básico',
    media: 'Intermedio',
    alta: 'Avanzado'
  };

  return nombres[dificultad] || 'Sin clasificar';
};

onMounted(async () => {
  try {
    casos.value = await api('/casos');
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});
</script>

<template>
  <section class="casos-page">
    <Pasos :paso="1" />

    <div class="casos-encabezado">
      <div>
        <h1>Selecciona un caso clínico</h1>
        <p class="sub">
          Explora la imagen, formula tu hipótesis y contrástala
          con la orientación de un tutor de IA.
        </p>
      </div>

      <span class="casos-total">
        {{ casos.length }} casos disponibles
      </span>
    </div>

    <div class="casos-filtros" aria-label="Filtrar casos por dificultad">
      <button
        v-for="filtro in filtros"
        :key="filtro.id"
        type="button"
        :class="{ activo: filtroActivo === filtro.id }"
        :aria-pressed="filtroActivo === filtro.id"
        @click="filtroActivo = filtro.id"
      >
        {{ filtro.nombre }}
      </button>
    </div>

    <p v-if="error" class="err">{{ error }}</p>

    <div v-else-if="cargando" class="casos-estado">
      Cargando casos clínicos...
    </div>

    <div v-else-if="casosFiltrados.length === 0" class="casos-estado">
      No hay casos disponibles en esta categoría.
    </div>

    <div v-else class="casos-grid">
      <article
        v-for="c in casosFiltrados"
        :key="c.id"
        class="caso-card"
      >
        <div class="caso-imagen">
          <img
            v-if="c.imagen"
            :src="c.imagen"
            :alt="`Imagen del caso: ${c.titulo}`"
            loading="lazy"
          />
          <div v-else class="caso-sin-imagen">
            Imagen no disponible
          </div>
        </div>

        <div class="caso-contenido">
          <span :class="['caso-dificultad', c.dificultad || 'sin-clasificar']">
            {{ nombreDificultad(c.dificultad) }}
          </span>

          <h2>{{ c.titulo }}</h2>

          <router-link :to="`/caso/${c.id}`" class="caso-enlace">
            Iniciar caso
            <span aria-hidden="true">→</span>
          </router-link>
        </div>
      </article>
    </div>
  </section>
</template>
