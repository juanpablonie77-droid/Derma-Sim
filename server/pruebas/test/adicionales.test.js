// Pruebas unitarias del tutor de IA (CP019 a CP022, CP024, CP033). No usan red ni base de datos.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TutorIAAdapter, TutorMetricasDecorator, TutorFactorySimulado, TutorFactoryReal,
  ClienteSimulado, ClienteHTTP, ClienteGemini, RetroExplicable, RetroBreve
} from '../src/tutor/index.js';

const caso = { historia_clinica: 'Lesión en espalda', diagnostico_referencia: 'Sospecha de melanoma' };

// Cliente falso que guarda el prompt que recibe y responde lo que se le indique.
const espia = (respuesta) => ({
  nombre: 'espia', prompt: '',
  async completar(p) { this.prompt = p; return respuesta; }
});

test('CP019 el adaptador devuelve el formato interno', async () => {
  const cliente = espia({ veredicto: 'parcial', texto: 'T', evidencia: 'E' });
  const r = await new TutorIAAdapter({ cliente, estrategia: new RetroExplicable() })
    .evaluar(caso, { diagnostico: 'melanoma' });
  assert.deepEqual(r, { resultado: 'parcial', retroalimentacion: 'T', evidencia: 'E', modelo: 'espia' });
});

test('CP020 las fábricas crean el cliente correcto y lo decoran con métricas', () => {
  const simulado = new TutorFactorySimulado().crear({});
  const real = new TutorFactoryReal().crear({ claveIA: 'x', modelo: 'm', retro: 'breve' });
  assert.ok(simulado instanceof TutorMetricasDecorator && real instanceof TutorMetricasDecorator);
  assert.ok(simulado.interno.cliente instanceof ClienteSimulado);
  assert.ok(real.interno.cliente instanceof ClienteHTTP);
  assert.ok(real.interno.estrategia instanceof RetroBreve);
});

test('CP021 la retroalimentación explicable envía la referencia y pide evidencia', async () => {
  const cliente = espia({ veredicto: 'correcto', texto: 'T', evidencia: 'bordes irregulares' });
  const r = await new TutorIAAdapter({ cliente, estrategia: new RetroExplicable() })
    .evaluar(caso, { diagnostico: 'melanoma' });
  assert.match(cliente.prompt, /Diagnóstico de referencia: Sospecha de melanoma/);
  assert.match(cliente.prompt, /evidencia visual y clínica/);
  assert.ok(r.evidencia);
});

test('CP022 la retroalimentación breve pide tres frases', async () => {
  const cliente = espia({ veredicto: 'correcto', texto: 'T' });
  await new TutorIAAdapter({ cliente, estrategia: new RetroBreve() }).evaluar(caso, { diagnostico: 'x' });
  assert.match(cliente.prompt, /tres frases/);
});

test('CP024 respuesta incompleta del tutor no genera texto inventado', async () => {
  const a = new TutorIAAdapter({ cliente: espia({ veredicto: 'correcto' }), estrategia: new RetroBreve() });
  await assert.rejects(a.evaluar(caso, { diagnostico: 'x' }), /Respuesta incompleta/);
});

test('CP024 Gemini con límite agotado (HTTP 429) se reporta como servicio no disponible', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 429 }));
  await assert.rejects(new ClienteGemini({ clave: 'x' }).completar('p'),
    (e) => e.estado === 'limite' && /429/.test(e.message));
});

test('CP033 el decorador mide el tiempo de respuesta', async () => {
  const lento = { async evaluar() { await new Promise((ok) => setTimeout(ok, 20)); return {}; } };
  const r = await new TutorMetricasDecorator(lento).evaluar(caso, {});
  assert.ok(Number.isInteger(r.tiempoMs) && r.tiempoMs >= 15, `tiempoMs=${r.tiempoMs}`);
});
