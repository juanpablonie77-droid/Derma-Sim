<script setup>
import { ref, computed, nextTick, watch } from 'vue';
const props = defineProps({ src: String });
const zoom = ref(100), giro = ref(0), marco = ref(null), dialogo = ref(null), ampliada = ref(false), boton = ref(null);
const fallo = ref(false);
const anchoGrande = computed(() => `min(${zoom.value}%, ${68 * zoom.value / 100}vh)`);
const ancho = computed(() => `min(${zoom.value}%, ${420 * zoom.value / 100}px)`);
function cambiar(delta) { zoom.value = Math.max(100, Math.min(400, zoom.value + delta)); }
function reiniciar() { zoom.value = 100; giro.value = 0; if (marco.value) { marco.value.scrollLeft = 0; marco.value.scrollTop = 0; } }
function rotar() { giro.value = (giro.value + 90) % 360; }
async function abrir() { ampliada.value = true; await nextTick(); if (dialogo.value && !dialogo.value.open) dialogo.value.showModal(); }
function cerrar() { if (dialogo.value?.open) dialogo.value.close(); }
function alCerrar() { ampliada.value = false; nextTick(() => boton.value?.focus()); }
watch(() => props.src, () => { fallo.value = false; reiniciar(); cerrar(); });
</script>
<template>
  <div class="clinica-viewer">
    <div v-if="!src || fallo" class="clinica-vacio">Imagen no disponible</div>
    <template v-else>
      <div class="clinica-marco" ref="marco" tabindex="0" aria-label="Imagen clínica; desplaza para explorar cuando está ampliada">
        <div class="clinica-lienzo" :style="{ width: ancho }">
          <img :src="src" alt="Imagen dermatoscópica del caso" :style="{ transform: `rotate(${giro}deg)` }" @error="fallo = true" />
        </div>
      </div>
      <div class="clinica-controles" role="group" aria-label="Controles de imagen">
        <button type="button" @click="cambiar(-25)" :disabled="zoom === 100" aria-label="Reducir zoom">−</button>
        <output aria-live="polite">{{ zoom }}%</output>
        <button type="button" @click="cambiar(25)" :disabled="zoom === 400" aria-label="Aumentar zoom">+</button>
        <button type="button" @click="rotar" aria-label="Girar 90 grados">↻ Girar</button>
        <button type="button" @click="reiniciar">Restablecer</button>
        <button type="button" ref="boton" @click="abrir">⛶ Ampliar</button>
      </div>
      <p class="clinica-nota">Amplía y desplaza la imagen para explorar los detalles.</p>
      <dialog ref="dialogo" class="clinica-dialogo" @close="alCerrar">
        <div class="clinica-cabecera"><strong>Imagen dermatoscópica</strong><button type="button" @click="cerrar" autofocus>Cerrar ×</button></div>
        <div v-if="ampliada" class="clinica-marco clinica-marco-grande" tabindex="0" aria-label="Imagen ampliada desplazable">
          <div class="clinica-lienzo" :style="{ width: anchoGrande }"><img :src="src" alt="Imagen dermatoscópica ampliada" :style="{ transform: `rotate(${giro}deg)` }" /></div>
        </div>
        <div class="clinica-controles" role="group" aria-label="Controles de imagen ampliada">
          <button type="button" @click="cambiar(-25)" :disabled="zoom === 100" aria-label="Reducir zoom">−</button><output aria-live="polite">{{ zoom }}%</output><button type="button" @click="cambiar(25)" :disabled="zoom === 400" aria-label="Aumentar zoom">+</button><button type="button" @click="rotar">↻ Girar</button><button type="button" @click="reiniciar">Restablecer</button>
        </div>
      </dialog>
    </template>
  </div>
</template>
<style scoped>
.clinica-viewer{min-width:0;margin:0 0 14px}.clinica-marco{overflow:auto;max-height:420px;background:#eef2f4;border:1px solid #dce5eb;border-radius:7px}.clinica-lienzo{min-width:0;aspect-ratio:1;display:grid;place-items:center;overflow:hidden}.clinica-lienzo img{display:block;width:100%;height:100%;object-fit:contain;aspect-ratio:1}.clinica-controles{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:10px 0 2px}.clinica-controles button,.clinica-cabecera button{border:1px solid #dce5eb;background:#fff;color:#1d4e70;border-radius:6px;font:inherit;font-size:12px;font-weight:600;padding:8px 10px;cursor:pointer}.clinica-controles button:disabled{opacity:.45;cursor:not-allowed}.clinica-controles button:not(:disabled):hover,.clinica-cabecera button:hover{background:#edf4f7}.clinica-controles output{font-size:12px;min-width:45px;text-align:center;font-variant-numeric:tabular-nums;color:#344b5b}.clinica-nota{font-size:11px;color:#647382;margin:5px 0}.clinica-vacio{padding:35px;text-align:center;background:#f4f7f9;color:#647382;border-radius:7px}.clinica-dialogo{width:min(960px,94vw);max-height:94vh;border:1px solid #dce5eb;border-radius:12px;padding:16px;color:#243442;background:#fff}.clinica-dialogo::backdrop{background:#172b3bcc}.clinica-cabecera{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.clinica-marco-grande{max-height:68vh}.clinica-marco-grande .clinica-lienzo{aspect-ratio:1;min-width:0;max-width:none}.clinica-marco-grande .clinica-lienzo img{max-height:none}@media(max-width:600px){.clinica-controles button{padding:8px}.clinica-dialogo{padding:10px}}
</style>
