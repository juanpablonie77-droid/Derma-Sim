
<script setup>
</script>

<template>
  <section class="tutor">
    <header class="encabezado">
      <div>
        <p class="etiqueta">DERMA-SIM</p>
        <h1>Información del tutor IA</h1>
        <p class="sub">
          Conoce al asistente educativo que te acompaña
          durante tus prácticas dermatológicas.
        </p>
      </div>

      <router-link to="/casos" class="btn">
        Volver a los casos
      </router-link>
    </header>

    <section class="presentacion">
      <div class="icono">
        <span>IA</span>
      </div>

      <h2>Tutor IA DERMA-SIM</h2>
      <span class="estado">Asistente educativo</span>

      <p>
        Soy un asistente de inteligencia artificial diseñado
        para acompañarte en el aprendizaje del razonamiento
        clínico dermatológico.
      </p>
    </section>

    <div class="funciones">
      <article class="tarjeta">
        <h3>¿Qué puedo hacer?</h3>
        <ul>
          <li>Evaluar tus decisiones en casos clínicos educativos.</li>
          <li>Ofrecer retroalimentación sobre tus respuestas.</li>
          <li>Explicar evidencias visuales y clínicas.</li>
          <li>Ayudarte a fortalecer tu razonamiento clínico.</li>
        </ul>
      </article>

      <article class="tarjeta">
        <h3>¿Cómo funciona?</h3>
        <ul>
          <li>Seleccionas un caso clínico.</li>
          <li>Analizas la información disponible.</li>
          <li>Registras tu hipótesis diagnóstica.</li>
          <li>Recibes una evaluación y retroalimentación.</li>
        </ul>
      </article>
    </div>

    <section class="advertencia">
      <h3>Importante</h3>
      <p>
        DERMA-SIM y su tutor IA tienen fines exclusivamente
        educativos. No realizan diagnósticos de pacientes reales
        ni sustituyen el criterio de profesionales de salud.
      </p>
    </section>

    <div class="acciones">
      <router-link to="/casos" class="btn">
        Explorar casos clínicos
      </router-link>
    </div>
  </section>
</template>

<style scoped>
.tutor {
  max-width: 900px;
  margin: 0 auto;
}

.encabezado {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 24px;
}

.etiqueta {
  color: #1d4e7a;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
}

.presentacion {
  text-align: center;
  padding: 32px;
  background: white;
  border: 1px solid #d9e0e8;
  border-radius: 14px;
}

.icono {
  width: 76px;
  height: 76px;
  display: grid;
  place-items: center;
  margin: 0 auto 16px;
  background: #e8f0f8;
  color: #1d4e7a;
  border-radius: 50%;
  font-size: 26px;
  font-weight: 800;
}

.estado {
  display: inline-block;
  padding: 6px 14px;
  border-radius: 20px;
  background: #e8f0f8;
  color: #1d4e7a;
  font-size: 13px;
}

.presentacion p {
  max-width: 600px;
  margin: 18px auto 0;
  color: #5b6975;
  line-height: 1.6;
}

.funciones {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 20px;
}

.tarjeta {
  background: white;
  border: 1px solid #d9e0e8;
  border-radius: 12px;
  padding: 22px;
}

.tarjeta h3 {
  color: #1d4e7a;
}

.tarjeta li {
  margin-bottom: 12px;
  line-height: 1.5;
}

.advertencia {
  margin-top: 20px;
  padding: 20px;
  background: #e8f0f8;
  border-radius: 12px;
  color: #28506f;
  line-height: 1.6;
}

.acciones {
  margin-top: 24px;
  text-align: center;
}

@media (max-width: 650px) {
  .funciones {
    grid-template-columns: 1fr;
  }
}
</style>
