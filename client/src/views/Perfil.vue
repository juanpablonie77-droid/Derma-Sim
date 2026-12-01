<script setup>
import { computed } from 'vue';
import { useAuth } from '../stores.js';

const auth = useAuth();

const usuario = computed(() => auth.usuario);

const rolTexto = computed(() => {
  if (usuario.value?.rol === 'estudiante') return 'Estudiante';
  if (usuario.value?.rol === 'revisor') return 'Revisor clínico';
  return 'Usuario';
});
</script>

<template>
  <section class="perfil">
    <header class="perfil-encabezado">
      <div>
        <p class="etiqueta">MI CUENTA</p>
        <h1>Mi perfil</h1>
        <p class="sub">
          Consulta tu información dentro de DERMA-SIM.
        </p>
      </div>

      <router-link :to="usuario?.rol === 'revisor' ? '/revisor' : '/casos'" class="btn">
        {{ usuario?.rol === 'revisor' ? 'Volver al panel de revisión' : 'Volver a los casos' }}
      </router-link>
    </header>

    <div v-if="usuario" class="perfil-grid"><section class="perfil-tarjeta">
      <div class="avatar">
        {{ usuario.nombre?.charAt(0)?.toUpperCase() || 'U' }}
      </div>

      <h2>{{ usuario.nombre }}</h2>
      <span class="rol">{{ rolTexto }}</span>

      <div class="datos">
        <div class="dato">
          <span>Nombre completo</span>
          <strong>{{ usuario.nombre }}</strong>
        </div>

        <div class="dato">
          <span>Correo institucional</span>
          <strong>{{ usuario.correo }}</strong>
        </div>

        <div class="dato">
          <span>Rol en la plataforma</span>
          <strong>{{ rolTexto }}</strong>
        </div>

        <div class="dato">
          <span>Identificador</span>
          <strong>{{ usuario.id }}</strong>
        </div>
      </div>

      <p class="nota">
        Esta información corresponde a los datos registrados
        en tu cuenta.
      </p>
    </section><aside v-if="usuario.rol === 'revisor'" class="panel perfil-actividad"><p class="eyebrow">GESTIÓN CLÍNICA</p><h2>Tu espacio de revisión</h2><p class="sub">Administra los casos educativos y verifica su disponibilidad para los estudiantes.</p><div class="tareas-perfil"><article><h3>Revisión clínica</h3><p>Consulta diagnósticos de referencia y registra tus observaciones.</p></article><article><h3>Clasificación y seguridad</h3><p>Asigna dificultad y verifica la licencia y desidentificación de las imágenes.</p></article><article><h3>Administración de casos</h3><p>Activa, desactiva y reactiva casos desde tu panel.</p></article></div><router-link to="/revisor" class="btn">Ir al panel de revisión →</router-link></aside><aside v-else class="panel perfil-actividad"><p class="eyebrow">ACTIVIDAD ACADÉMICA</p><h2>Tu aprendizaje en Derma-Sim</h2><p class="sub">Consulta tus sesiones, resultados y evolución en el panel de progreso.</p><router-link v-if="usuario.rol === 'estudiante'" to="/estudiante" class="btn">Ver mi progreso →</router-link></aside></div>

    <section v-else class="perfil-tarjeta">
      <h2>No hay una sesión activa</h2>
      <router-link to="/login" class="btn">
        Iniciar sesión
      </router-link>
    </section>
  </section>
</template>

<style scoped>
.perfil {
  max-width: 850px;
  margin: 0 auto;
}

.perfil-encabezado {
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

.perfil-tarjeta {
  background: white;
  border: 1px solid #d9e0e8;
  border-radius: 14px;
  padding: 30px;
  text-align: center;
}

.avatar {
  width: 76px;
  height: 76px;
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
  border-radius: 50%;
  background: #1d4e7a;
  color: white;
  font-size: 30px;
  font-weight: 700;
}

.perfil-tarjeta h2 {
  margin: 8px 0;
}

.rol {
  display: inline-block;
  padding: 6px 14px;
  border-radius: 20px;
  background: #e8f0f8;
  color: #1d4e7a;
  font-size: 13px;
}

.datos {
  margin-top: 28px;
  text-align: left;
}

.dato {
  padding: 15px 0;
  border-bottom: 1px solid #e5e9ee;
}

.dato span,
.dato strong {
  display: block;
  overflow-wrap: anywhere;
}

.dato span {
  color: #687684;
  font-size: 13px;
  margin-bottom: 6px;
}

.dato strong {
  font-size: 15px;
}

.nota {
  color: #687684;
  font-size: 12px;
  margin-top: 24px;
}

@media (max-width: 600px) {
  .perfil-tarjeta {
    padding: 20px;
  }
}
.tareas-perfil { display:grid; gap:10px; margin:18px 0; }
.tareas-perfil article { background:#f4f7f9; padding:14px 16px; border-radius:8px; }
.tareas-perfil h3 { margin:0 0 4px; color:#294c64; }
.tareas-perfil p { margin:0; color:#647382; font-size:13px; }
</style>
