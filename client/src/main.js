import { createApp } from 'vue';
import { createPinia } from 'pinia';
import {
  createRouter,
  createWebHistory
} from 'vue-router';

import App from './App.vue';
import './style.css';

// --- Importacion de vistas ---

import Login from './views/Login.vue';
import Registro from './views/Registro.vue';
import Casos from './views/Casos.vue';
import Visor from './views/Visor.vue';
import Decision from './views/Decision.vue';
import Resultado from './views/Resultado.vue';
import Revisor from './views/Revisor.vue';
import Estudiante from './views/Estudiante.vue';
import Perfil from './views/Perfil.vue';
import Tutor from './views/Tutor.vue';
import Recuperar from './views/Recuperar.vue';
import RecuperacionEnviada from './views/RecuperacionEnviada.vue';
import Restablecer from './views/Restablecer.vue';

import { useAuth } from './stores.js';

// --- Configuracion de Pinia ---

const pinia = createPinia();

// --- Configuracion del router ---

const router = createRouter({

  history: createWebHistory(),

  routes: [

    {
      path: '/',
      redirect: '/casos'
    },

    // --- Rutas publicas ---

    {
      path: '/login',
      component: Login,
      meta: { publica: true }
    },

    {
      path: '/registro',
      component: Registro,
      meta: { publica: true }
    },

    {
      path: '/recuperar',
      component: Recuperar,
      meta: { publica: true }
    },

    {
      path: '/recuperacion-enviada',
      component: RecuperacionEnviada,
      meta: { publica: true }
    },

    {
      path: '/restablecer/:token',
      component: Restablecer,
      meta: { publica: true }
    },

    // --- Rutas protegidas ---

    {
      path: '/casos',
      component: Casos
    },

    {
      path: '/caso/:id',
      component: Visor
    },

    {
      path: '/sesion/:id/decision',
      component: Decision,
      meta: {
        roles: ['estudiante']
      }
    },

    {
      path: '/sesion/:id/resultado',
      component: Resultado
    },

    {
      path: '/revisor',
      component: Revisor,
      meta: {
        roles: ['revisor']
      }
    },

    {
      path: '/estudiante',
      component: Estudiante,
      meta: {
        roles: ['estudiante']
      }
    },

    {
      path: '/perfil',
      component: Perfil
    },

    {
      path: '/tutor',
      component: Tutor,
      meta: {
        roles: ['estudiante']
      }
    },

    // --- Ruta no encontrada ---

    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }

  ]

});

// --- Comprobar informacion del JWT ---

function obtenerSesion() {

  const token = localStorage.getItem('token');

  if (!token) {
    return null;
  }

  try {

    const partes = token.split('.');

    if (partes.length !== 3) {
      return null;
    }

    // Convertir Base64URL a Base64

    const base64 = partes[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const base64Completo = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      '='
    );

    const bytes = Uint8Array.from(
      atob(base64Completo),
      c => c.charCodeAt(0)
    );

    const datos = JSON.parse(
      new TextDecoder().decode(bytes)
    );

    // Comprobar que el token contiene
    // la marca de autenticacion 2FA

    if (datos.mfa !== true) {
      return null;
    }

    // Comprobar caducidad

    if (
      typeof datos.exp !== 'number' ||
      datos.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    // Comprobar identificador

    if (
      typeof datos.id !== 'string' ||
      !datos.id
    ) {
      return null;
    }

    // Comprobar rol

    if (
      !['estudiante', 'revisor'].includes(
        datos.rol
      )
    ) {
      return null;
    }

    return datos;

  } catch {

    return null;

  }
}

// --- Dashboard segun el rol ---

function destinoUsuario(rol) {

  return rol === 'revisor'
    ? '/revisor'
    : '/casos';

}

// --- Proteccion de rutas ---

router.beforeEach((to) => {

  const auth = useAuth(pinia);

  const sesion = obtenerSesion();

  const sesionLocalValida =
    sesion &&
    auth.usuario &&
    auth.usuario.id === sesion.id &&
    auth.usuario.rol === sesion.rol;

  // Eliminar sesiones antiguas o invalidas

  if (!sesionLocalValida) {

    if (
      localStorage.getItem('token') ||
      localStorage.getItem('usuario') ||
      auth.usuario
    ) {
      auth.salir();
    }

    // Permitir rutas publicas

    if (to.meta.publica) {
      return true;
    }

    return '/login';

  }

  // Evitar regresar al login si ya inicio sesion

  if (
    to.path === '/login' ||
    to.path === '/registro'
  ) {
    return destinoUsuario(sesion.rol);
  }

  // Validar permisos segun el rol

  if (
    to.meta.roles &&
    !to.meta.roles.includes(sesion.rol)
  ) {
    return destinoUsuario(sesion.rol);
  }

  return true;

});

// --- Inicializacion de Vue ---

createApp(App)
  .use(pinia)
  .use(router)
  .mount('#app');