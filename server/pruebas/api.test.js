// Pruebas funcionales y de integración contra la API en ejecución (npm start).
// Usa cuentas de PRUEBA: crea sesiones reales en la base de datos configurada.
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:3000/api';
const { EST_EMAIL, EST_PASS, REV_EMAIL, REV_PASS } = process.env;
if (!EST_EMAIL || !EST_PASS || !REV_EMAIL || !REV_PASS)
  throw new Error('Define EST_EMAIL, EST_PASS, REV_EMAIL y REV_PASS antes de ejecutar');

async function pedir(ruta, { method = 'GET', body, token } = {}) {
  const r = await fetch(BASE + ruta, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  console.log(`   ${method} ${ruta} -> ${r.status} ${data.error ?? ''}`);
  return { status: r.status, data };
}
const login = (correo, clave) => pedir('/auth/login', { method: 'POST', body: { correo, clave } });

let est, rev, casoId, sesionId;

test('CP001/CP002/CP008 ingreso de estudiante y revisor', async () => {
  const a = await login(EST_EMAIL, EST_PASS);
  const b = await login(REV_EMAIL, REV_PASS);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal(a.data.usuario.rol, 'estudiante'); assert.equal(b.data.usuario.rol, 'revisor');
  est = a.data.token; rev = b.data.token;
});
test('CP003/CP004 campos vacíos -> 400', async () => {
  assert.equal((await login(EST_EMAIL, '')).status, 400);
  assert.equal((await login('', 'abc12345')).status, 400);
});
test('CP005/CP006 mismo mensaje para clave errada y usuario inexistente', async () => {
  const a = await login(EST_EMAIL, 'clave-equivocada');
  const b = await login('nadie@usc.edu.co', 'clave-equivocada');
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.data.error, b.data.error);
});
test('CP009/CP042 sin credenciales -> 401', async () => {
  assert.equal((await pedir('/casos')).status, 401);
  assert.equal((await pedir('/sesiones/x/decision', { method: 'POST', body: { diagnostico: 'a' } })).status, 401);
});
test('CP011 ver historia e imagen de un caso activo, sin exponer la respuesta', async () => {
  const lista = await pedir('/casos', { token: est });
  assert.ok(lista.data.length > 0, 'No hay casos activos');
  casoId = lista.data[0].id;
  const c = await pedir(`/casos/${casoId}`, { token: est });
  assert.ok(c.data.historia_clinica && c.data.imagenes.length);
  assert.equal(c.data.diagnostico_referencia, undefined);
});
test('CP012 caso inexistente -> 404', async () => {
  assert.equal((await pedir('/casos/no-existe', { token: est })).status, 404);
});
test('CP030/CP038 crear sesión aceptando avisos', async () => {
  assert.equal((await pedir('/sesiones', { method: 'POST', token: est, body: { casoId } })).status, 400);
  const s = await pedir('/sesiones', { method: 'POST', token: est, body: { casoId, avisosAceptados: true } });
  assert.equal(s.status, 201); sesionId = s.data.id;
});
test('CP016 evaluar sin decisión -> 409', async () => {
  assert.equal((await pedir(`/sesiones/${sesionId}/evaluar`, { method: 'POST', token: est })).status, 409);
});
test('CP014/CP015/CP044 decisión vacía, muy larga o ausente -> 400', async () => {
  for (const body of [{ diagnostico: '   ' }, { diagnostico: 'a'.repeat(201) }, {}])
    assert.equal((await pedir(`/sesiones/${sesionId}/decision`, { method: 'POST', token: est, body })).status, 400);
});
test('CP013 registrar decisión', async () => {
  const r = await pedir(`/sesiones/${sesionId}/decision`, { method: 'POST', token: est, body: { diagnostico: 'Melanoma', hipotesis: 'Bordes irregulares' } });
  assert.equal(r.data.estado, 'decision_registrada');
});
test('CP023/CP036/CP039 evaluación del tutor y tiempo de respuesta', async () => {
  const t0 = Date.now();
  const r = await pedir(`/sesiones/${sesionId}/evaluar`, { method: 'POST', token: est });
  const ms = Date.now() - t0;
  console.log(`   Tiempo total: ${ms} ms | modelo: ${r.data.evaluacion?.modelo}`);
  assert.equal(r.status, 200);
  assert.ok(['correcto', 'parcial', 'incorrecto'].includes(r.data.evaluacion.resultado));
  assert.ok(ms <= 10000, `Supera la meta de 10 s: ${ms} ms`);
});
test('CP032 segunda evaluación -> 409', async () => {
  assert.equal((await pedir(`/sesiones/${sesionId}/evaluar`, { method: 'POST', token: est })).status, 409);
});
test('CP037 el revisor califica de 0 a 5; 6 se rechaza', async () => {
  const url = `/sesiones/${sesionId}/metricas`;
  assert.equal((await pedir(url, { method: 'PUT', token: rev, body: { coherencia: 4, pertinencia: 5 } })).status, 200);
  assert.equal((await pedir(url, { method: 'PUT', token: rev, body: { coherencia: 6, pertinencia: 5 } })).status, 400);
});
test('CP043 el estudiante no accede a funciones del revisor -> 403', async () => {
  assert.equal((await pedir('/revisor/casos', { token: est })).status, 403);
  assert.equal((await pedir('/metricas/resumen', { token: est })).status, 403);
});
test('CP040 banco de al menos 10 casos activos', async () => {
  const lista = await pedir('/casos', { token: est });
  console.log(`   Casos activos: ${lista.data.length}`);
  assert.ok(lista.data.length >= 10);
});
// Debe ir de último: bloquea el login durante 1 minuto.
test('CP045 superar el límite de uso -> 429', async () => {
  let ultimo;
  for (let i = 0; i < 12; i++) ultimo = await login('nadie@usc.edu.co', 'x1234567');
  assert.equal(ultimo.status, 429);
});
