
<script setup>
import {
  ref,
  computed,
  nextTick,
  watch,
  onMounted,
  onUnmounted
} from 'vue';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const props = defineProps({
  src: String
});

const zoom = ref(100);
const marco = ref(null);
const marcoGrande = ref(null);
const dialogo = ref(null);
const ampliada = ref(false);
const boton = ref(null);
const fallo = ref(false);
const modo3D = ref(true);

let visorPrincipal = null;
let visorGrande = null;

const ancho = computed(() => `${zoom.value}%`);

function crearVisor(contenedor) {
  if (!contenedor || !props.src) return null;

  let renderer;
  let controls;
  let geometry;
  let material;
  let textura;
  let mapaAltura;
  let malla;
  let animacion;
  let observer;
  let destruido = false;

  try {
    const escena = new THREE.Scene();
    escena.background = new THREE.Color(0xeef2f4);

    const camara = new THREE.PerspectiveCamera(
      38,
      1,
      0.1,
      100
    );

    camara.position.set(0, 0, 5);

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    contenedor.appendChild(renderer.domElement);

    controls = new OrbitControls(
      camara,
      renderer.domElement
    );

    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.minDistance = 2;
    controls.maxDistance = 9;
    controls.maxPolarAngle = Math.PI * 0.85;

    escena.add(
      new THREE.AmbientLight(0xffffff, 1.5)
    );

    const luzPrincipal = new THREE.DirectionalLight(
      0xffffff,
      3
    );

    luzPrincipal.position.set(-3, 4, 5);
    escena.add(luzPrincipal);

    const luzSecundaria = new THREE.DirectionalLight(
      0xc5dfff,
      1.2
    );

    luzSecundaria.position.set(4, -2, 3);
    escena.add(luzSecundaria);

    const luzRelleno = new THREE.PointLight(
      0xffffff,
      0.7
    );

    luzRelleno.position.set(0, 3, -3);
    escena.add(luzRelleno);

    const cargador = new THREE.TextureLoader();

    cargador.load(
      props.src,
      (imagen) => {
        if (destruido) {
          imagen.dispose();
          return;
        }

        textura = imagen;
        textura.colorSpace = THREE.SRGBColorSpace;
        textura.anisotropy =
          renderer.capabilities.getMaxAnisotropy();

        // Crear mapa de profundidad aproximado
        // a partir de la luminosidad de la fotografía.

        const fuente = imagen.image;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const MAX = 256;

        const factor = Math.min(
          MAX / fuente.width,
          MAX / fuente.height,
          1
        );

        canvas.width = Math.max(
          2,
          Math.round(fuente.width * factor)
        );

        canvas.height = Math.max(
          2,
          Math.round(fuente.height * factor)
        );

        ctx.drawImage(
          fuente,
          0,
          0,
          canvas.width,
          canvas.height
        );

        const pixels = ctx.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        );

        for (let i = 0; i < pixels.data.length; i += 4) {
          const r = pixels.data[i];
          const g = pixels.data[i + 1];
          const b = pixels.data[i + 2];

          const luminosidad =
            0.299 * r +
            0.587 * g +
            0.114 * b;

          const profundidad = Math.max(
            0,
            Math.min(
              255,
              128 + (128 - luminosidad) * 0.9
            )
          );

          pixels.data[i] = profundidad;
          pixels.data[i + 1] = profundidad;
          pixels.data[i + 2] = profundidad;
          pixels.data[i + 3] = 255;
        }

        ctx.putImageData(pixels, 0, 0);

        mapaAltura = new THREE.CanvasTexture(canvas);

        const aspecto = fuente.width / fuente.height;

        const anchoPlano = aspecto >= 1 ? 4 : 4 * aspecto;
        const altoPlano = aspecto >= 1 ? 4 / aspecto : 4;

        geometry = new THREE.PlaneGeometry(
          anchoPlano,
          altoPlano,
          180,
          180
        );

        material = new THREE.MeshStandardMaterial({
          map: textura,
          displacementMap: mapaAltura,
          displacementScale: 0.16,
          displacementBias: -0.08,
          bumpMap: mapaAltura,
          bumpScale: 0.035,
          roughness: 0.72,
          metalness: 0,
          side: THREE.DoubleSide
        });

        malla = new THREE.Mesh(geometry, material);

        escena.add(malla);

        const dimension = Math.max(
          anchoPlano,
          altoPlano
        );

        camara.position.z = dimension * 1.35;
        controls.target.set(0, 0, 0);
        controls.update();

        ajustarTamano();
      },
      undefined,
      () => {
        if (!destruido) {
          fallo.value = true;
        }
      }
    );

    function ajustarTamano() {
      if (!renderer || destruido) return;

      const width = contenedor.clientWidth;
      const height = contenedor.clientHeight;

      if (!width || !height) return;

      renderer.setSize(width, height);

      camara.aspect = width / height;
      camara.updateProjectionMatrix();
    }

    observer = new ResizeObserver(ajustarTamano);
    observer.observe(contenedor);

    function renderizar() {
      if (destruido) return;

      animacion = requestAnimationFrame(renderizar);

      controls.update();
      renderer.render(escena, camara);
    }

    renderizar();
    ajustarTamano();

    return {
      acercar(factor) {
        camara.position.multiplyScalar(factor);
        controls.update();
      },

      rotar() {
        if (malla) {
          malla.rotation.z += Math.PI / 2;
        }
      },

      reiniciar() {
        if (malla) {
          malla.rotation.set(0, 0, 0);
        }

        controls.reset();
      },

      destruir() {
        destruido = true;

        cancelAnimationFrame(animacion);

        observer?.disconnect();

        controls.dispose();

        geometry?.dispose();
        material?.dispose();
        textura?.dispose();
        mapaAltura?.dispose();

        renderer.dispose();

        renderer.domElement.remove();
      }
    };

  } catch (error) {
    console.error('[DERMA-SIM 3D]', error);
    fallo.value = true;
    renderer?.dispose();
    return null;
  }
}

function inicializarVisores() {
  if (!props.src || fallo.value) return;

  destruirVisores();

  visorPrincipal = crearVisor(marco.value);

  if (ampliada.value && marcoGrande.value) {
    visorGrande = crearVisor(marcoGrande.value);
  }
}

function destruirVisores() {
  visorPrincipal?.destruir();
  visorGrande?.destruir();

  visorPrincipal = null;
  visorGrande = null;
}

function cambiar(delta) {
  const nuevo = Math.max(
    100,
    Math.min(400, zoom.value + delta)
  );

  const factor = zoom.value / nuevo;

  zoom.value = nuevo;

  visorPrincipal?.acercar(factor);
  visorGrande?.acercar(factor);
}

function rotar() {
  visorPrincipal?.rotar();
  visorGrande?.rotar();
}

function reiniciar() {
  zoom.value = 100;

  visorPrincipal?.reiniciar();
  visorGrande?.reiniciar();
}

async function abrir() {
  ampliada.value = true;

  await nextTick();

  if (dialogo.value && !dialogo.value.open) {
    dialogo.value.showModal();
  }

  await nextTick();

  visorGrande = crearVisor(marcoGrande.value);
}

function cerrar() {
  if (dialogo.value?.open) {
    dialogo.value.close();
  }
}

function alCerrar() {
  ampliada.value = false;

  visorGrande?.destruir();
  visorGrande = null;

  nextTick(() => boton.value?.focus());
}

watch(
  () => props.src,
  async () => {
    fallo.value = false;
    zoom.value = 100;

    destruirVisores();

    await nextTick();

    inicializarVisores();
  }
);

onMounted(() => {
  nextTick(inicializarVisores);
});

onUnmounted(() => {
  destruirVisores();
});
</script>

<template>
  <div class="clinica-viewer">

    <div v-if="!src || fallo" class="clinica-vacio">
      Imagen no disponible
    </div>

    <template v-else>

      <div class="clinica-cabecera-3d">
        <span>EXPLORACIÓN DERMATOLÓGICA</span>
        <span class="clinica-etiqueta">
          3D INTERACTIVO
        </span>
      </div>

      <div
        ref="marco"
        class="clinica-marco-3d"
        aria-label="Modelo tridimensional interactivo. Arrastra para girar y utiliza la rueda para acercar."
      ></div>

      <div class="clinica-ayuda">
        <span>↔ Arrastra para girar</span>
        <span>⌕ Rueda para zoom</span>
        <span>Desplaza para explorar</span>
      </div>

      <div class="clinica-controles">

        <button
          type="button"
          @click="cambiar(-25)"
          :disabled="zoom === 100"
        >
          −
        </button>

        <output>{{ zoom }}%</output>

        <button
          type="button"
          @click="cambiar(25)"
          :disabled="zoom === 400"
        >
          +
        </button>

        <button type="button" @click="rotar">
          ↻ Girar
        </button>

        <button type="button" @click="reiniciar">
          Restablecer
        </button>

        <button
          type="button"
          ref="boton"
          @click="abrir"
        >
          ⛶ Ampliar
        </button>

      </div>

      <p class="clinica-nota">
        Representación educativa con profundidad visual aproximada.
        No constituye una reconstrucción anatómica real.
      </p>

      <dialog
        ref="dialogo"
        class="clinica-dialogo"
        @close="alCerrar"
      >

        <div class="clinica-cabecera">
          <strong>Exploración 3D de la lesión</strong>

          <button
            type="button"
            @click="cerrar"
          >
            Cerrar ×
          </button>
        </div>

        <div
          ref="marcoGrande"
          class="clinica-marco-3d clinica-marco-grande"
        ></div>

        <div class="clinica-controles">

          <button
            type="button"
            @click="cambiar(-25)"
            :disabled="zoom === 100"
          >
            −
          </button>

          <output>{{ zoom }}%</output>

          <button
            type="button"
            @click="cambiar(25)"
            :disabled="zoom === 400"
          >
            +
          </button>

          <button type="button" @click="rotar">
            ↻ Girar
          </button>

          <button type="button" @click="reiniciar">
            Restablecer
          </button>

        </div>

      </dialog>

    </template>

  </div>
</template>

<style scoped>
.clinica-viewer {
  min-width: 0;
  margin: 0 0 14px;
}

.clinica-cabecera-3d {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 9px;
  color: #344b5b;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .7px;
}

.clinica-etiqueta {
  background: #e0f2fe;
  color: #075985;
  border-radius: 20px;
  padding: 5px 9px;
  font-size: 10px;
}

.clinica-marco-3d {
  width: 100%;
  height: 390px;
  overflow: hidden;
  background: #eef2f4;
  border: 1px solid #dce5eb;
  border-radius: 10px;
  cursor: grab;
  touch-action: none;
}

.clinica-marco-3d:active {
  cursor: grabbing;
}

.clinica-marco-3d canvas {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
}

.clinica-ayuda {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  padding: 9px 4px;
  color: #647382;
  font-size: 10px;
}

.clinica-controles {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 0 2px;
}

.clinica-controles button,
.clinica-cabecera button {
  border: 1px solid #dce5eb;
  background: #fff;
  color: #1d4e70;
  border-radius: 6px;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 8px 10px;
  cursor: pointer;
}

.clinica-controles button:disabled {
  opacity: .45;
  cursor: not-allowed;
}

.clinica-controles button:not(:disabled):hover,
.clinica-cabecera button:hover {
  background: #edf4f7;
}

.clinica-controles output {
  font-size: 12px;
  min-width: 45px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  color: #344b5b;
}

.clinica-nota {
  font-size: 11px;
  color: #647382;
  margin: 7px 0;
}

.clinica-vacio {
  padding: 35px;
  text-align: center;
  background: #f4f7f9;
  color: #647382;
  border-radius: 7px;
}

.clinica-dialogo {
  width: min(960px, 94vw);
  max-height: 94vh;
  border: 1px solid #dce5eb;
  border-radius: 12px;
  padding: 16px;
  color: #243442;
  background: #fff;
}

.clinica-dialogo::backdrop {
  background: #172b3bcc;
}

.clinica-cabecera {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.clinica-marco-grande {
  height: min(65vh, 650px);
}

@media(max-width: 600px) {
  .clinica-marco-3d {
    height: 300px;
  }

  .clinica-controles button {
    padding: 8px;
  }

  .clinica-dialogo {
    padding: 10px;
  }
}
</style>
