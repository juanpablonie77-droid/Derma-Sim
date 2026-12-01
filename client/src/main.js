
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

import App from './App.vue';
import './style.css';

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


const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/casos' },
    { path: '/login', component: Login, meta: { publica: true } },
    { path: '/registro', component: Registro, meta: { publica: true } },
    { path: '/casos', component: Casos },
    { path: '/caso/:id', component: Visor },
    { path: '/sesion/:id/decision', component: Decision },
    { path: '/sesion/:id/resultado', component: Resultado },
    { path: '/revisor', component: Revisor },
    { path: '/estudiante', component: Estudiante },
    { path: '/perfil', component: Perfil },
    { path: '/tutor', component: Tutor },
    { path: '/recuperar', component: Recuperar, meta: { publica: true } },
    { path: '/recuperacion-enviada', component: RecuperacionEnviada, meta: { publica: true } },
    { path: '/restablecer/:token', component: Restablecer, meta: { publica: true } },
  ],
});

router.beforeEach((to) => {
  if (!to.meta.publica && !localStorage.getItem('token')) {
    return '/login';
  }

  return true;
});

createApp(App)
  .use(createPinia())
  .use(router)
  .mount('#app');
