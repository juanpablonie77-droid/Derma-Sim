<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../api.js';

const cargando = ref(true);
const error = ref('');
const estadisticas = ref({});
const resultados = ref({});
const historial = ref([]);

async function cargarResumen() {
  cargando.value = true;
  error.value = '';

  try {
    const respuesta = await api('/estudiante/resumen');

    estadisticas.value = respuesta.estadisticas || {};
    resultados.value = respuesta.resultados || {};
    historial.value = respuesta.historial || [];
  } catch (e) {
    error.value = e.message || 'No fue posible cargar tu progreso.';
  } finally {
    cargando.value = false;
  }
}

function fecha(valor) {
  if (!valor) return 'Sin fecha';

  return new Date(valor).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
}

function nombreEstado(estado) {
  const estados = {
    iniciada: 'Iniciada',
    decision_registrada: 'Decisión registrada',
    evaluada: 'Evaluada',
    evaluacion_fallida: 'Evaluación pendiente'
  };

  return estados[estado] || estado;
}

onMounted(cargarResumen);
</script>

<template>
  <div class="panel-estudiante">
    <header class="encabezado">
      <div>
        <p class="eyebrow">PANEL DEL ESTUDIANTE</p><h1>Mi progreso académico</h1>
        <p>Consulta tu actividad y evolución en DERMA-SIM.</p>
      </div>

      <router-link to="/casos" class="btn">
        Practicar un caso →
      </router-link>
    </header>

    <p v-if="cargando" class="estado">
      Cargando tu progreso...
    </p>

    <div v-else-if="error" class="error">
      {{ error }}
      <button class="btn" @click="cargarResumen">
        Intentar nuevamente
      </button>
    </div>

    <template v-else>
      <h2>Resumen de actividad</h2>

      <section class="estadisticas">
        <article class="tarjeta">
          <span>Casos iniciados</span>
          <strong>{{ estadisticas.casos_iniciados ?? 0 }}</strong>
        </article>

        <article class="tarjeta">
          <span>Casos evaluados</span>
          <strong>{{ estadisticas.casos_evaluados ?? 0 }}</strong>
        </article>

        <article class="tarjeta">
          <span>Casos pendientes</span>
          <strong>{{ estadisticas.casos_pendientes ?? 0 }}</strong>
        </article>
      </section>

      <h2>Resultados del tutor IA</h2>

      <section class="estadisticas">
        <article class="tarjeta resultado correcto">
          <span>Correctos</span>
          <strong>{{ resultados.correctos ?? 0 }}</strong>
        </article>

        <article class="tarjeta resultado parcial">
          <span>Parciales</span>
          <strong>{{ resultados.parciales ?? 0 }}</strong>
        </article>

        <article class="tarjeta resultado incorrecto">
          <span>Incorrectos</span>
          <strong>{{ resultados.incorrectos ?? 0 }}</strong>
        </article>
      </section>

      <section class="historial">
        <h2>Casos recientemente practicados</h2>

        <p v-if="historial.length === 0" class="vacio">
          Todavía no tienes sesiones registradas.
          ¡Comienza explorando un caso clínico!
        </p>

        <article
          v-for="caso in historial"
          :key="caso.id"
          class="caso"
        >
          <div>
            <h3>{{ caso.titulo }}</h3>
            <p>{{ fecha(caso.fecha_inicio) }}</p>
            <span class="estado-caso">
              {{ nombreEstado(caso.estado) }}
            </span>
          </div>

          <div class="detalle">
            <span v-if="caso.resultado">
              Resultado: {{ caso.resultado }}
            </span>

            <router-link
              v-if="caso.estado === 'evaluada'"
              :to="`/sesion/${caso.id}/resultado`"
              class="btn"
            >
              Ver resultado
            </router-link>

            <router-link
              v-else
              :to="`/caso/${caso.caso_id}`"
              class="btn sec"
            >
              Abrir caso
            </router-link>
          </div>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.panel-estudiante {
  max-width: 1100px;
  margin: auto;
}

.encabezado {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 30px;
}

.encabezado p {
  color: #65717d;
}

h2 {
  margin: 28px 0 14px;
}

.estadisticas {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.tarjeta {
  background: white;
  border: 1px solid #d9e0e8;
  border-radius: 12px;
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tarjeta span {
  color: #65717d;
  font-size: 14px;
}

.tarjeta strong {
  font-size: 30px;
  color: #1d4e7a;
}

.correcto strong {
  color: #27834b;
}

.parcial strong {
  color: #b47a19;
}

.incorrecto strong {
  color: #c0392b;
}

.historial {
  margin-top: 32px;
}

.caso {
  background: white;
  border: 1px solid #d9e0e8;
  border-radius: 10px;
  padding: 18px;
  margin-bottom: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.caso h3 {
  margin: 0 0 8px;
}

.caso p {
  color: #65717d;
  font-size: 13px;
}

.estado-caso {
  font-size: 12px;
  background: #e8f0f8;
  color: #28506f;
  padding: 5px 9px;
  border-radius: 12px;
}

.detalle {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.vacio,
.estado {
  color: #65717d;
  padding: 20px;
}

.error {
  color: #c0392b;
  background: #fdecea;
  padding: 16px;
  border-radius: 8px;
}

.error button {
  display: block;
  margin-top: 12px;
}

.btn.sec {
  background: white;
  color: #1d4e7a;
  border: 1px solid #d9e0e8;
}

@media (max-width: 650px) {
  .estadisticas {
    grid-template-columns: 1fr;
  }
}
</style>
