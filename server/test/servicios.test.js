// Pruebas de los servicios con una base de datos SIMULADA en memoria: no tocan Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = 'postgres://prueba:prueba@127.0.0.1:1/prueba';
const { db } = await import('../src/db.js');
const { CasoService } = await import('../src/services/CasoService.js');
const { SesionService, eventos } = await import('../src/services/SesionService.js');
const { ErrorIANoDisponible } = await import('../src/errores.js');

const usuario = { id: 'u1', rol: 'estudiante' };
const espera = () => new Promise((ok) => setImmediate(ok));

// reglas: lista de [expresión regular sobre el SQL, filas a devolver]
function simularBD(reglas) {
  const log = [];
  const query = async (sql, params) => {
    log.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    const regla = reglas.find(([re]) => re.test(log.at(-1).sql));
    let filas = regla ? regla[1] : [];
    if (typeof filas === 'function') filas = filas(params);
    return { rows: filas, rowCount: filas.length };
  };
  db.query = query;
  db.connect = async () => ({ query, release() {} });
  return { log, hubo: (re) => log.some((q) => re.test(q.sql)) };
}

const sesionFalsa = (estado) => ({ id_sesion: 's1', id_usuario: 'u1', id_caso: 'c1', estado });
const casoFalso = { id_caso: 'c1', titulo: 'Caso', diagnostico_referencia: 'Nevus', historia_clinica: 'H' };

function baseSesion(estado) {
  const sesion = sesionFalsa(estado);
  return {
    sesion,
    bd: simularBD([
      [/^SELECT \* FROM sesion/, () => [{ ...sesion }]],
      [/^SELECT \* FROM caso/, [casoFalso]],
      [/^SELECT \* FROM decision/, [{ diagnostico_estudiante: 'Nevus', hipotesis_clinica: 'simétrica' }]],
    ])
  };
}

const tutorOk = { evaluar: async () => ({ resultado: 'correcto', retroalimentacion: 'R', evidencia: 'E', modelo: 'sim', tiempoMs: 12 }) };
const tutorCaido = { evaluar: async () => { throw new ErrorIANoDisponible('sin respuesta', 'tiempo_agotado'); } };

test('CP012 un caso inexistente o inactivo responde 404', async () => {
  simularBD([]);
  await assert.rejects(CasoService.obtener('no-existe'), (e) => e.status === 404);
});

test('CP016 evaluar sin decisión responde 409', async () => {
  baseSesion('iniciada');
  await assert.rejects(new SesionService(tutorOk).evaluar('s1', usuario), /Primero se registra la decisión/);
});

test('CP024 si la IA falla: 503, sesión "evaluacion_fallida" y sin texto inventado', async () => {
  const { bd } = baseSesion('decision_registrada');
  await assert.rejects(new SesionService(tutorCaido).evaluar('s1', usuario), (e) => e.status === 503);
  await espera();
  assert.ok(bd.hubo(/SET estado = 'evaluacion_fallida'/));
  assert.ok(!bd.hubo(/INSERT INTO evaluacion/));
  assert.ok(!bd.hubo(/DELETE FROM decision/));
});

test('CP025 se puede reintentar sin volver a pedir la decisión', async () => {
  const { bd } = baseSesion('evaluacion_fallida');
  await new SesionService(tutorOk).evaluar('s1', usuario);
  assert.ok(bd.hubo(/INSERT INTO evaluacion/));
  assert.ok(!bd.hubo(/INSERT INTO decision/));
});

test('CP027 y CP041 no se activa un caso sin licencia ni desidentificación verificadas', async () => {
  simularBD([
    [/^SELECT \* FROM caso/, [{ ...casoFalso, estado: 'revisado' }]],
    [/^SELECT \* FROM imagen/, [{ licencia_verificada: false, desidentificada_verificada: false }]],
    [/FROM revision_caso/, [{ resultado: 'aprobado' }]],
  ]);
  await assert.rejects(CasoService.activar('c1'),
    (e) => e.status === 422 && /licencia/.test(e.message) && /desidentificación/.test(e.message));
});

test('CP028 no se activa un caso sin revisión clínica aprobada', async () => {
  simularBD([
    [/^SELECT \* FROM caso/, [{ ...casoFalso, estado: 'revisado' }]],
    [/^SELECT \* FROM imagen/, [{ licencia_verificada: true, desidentificada_verificada: true }]],
    [/FROM revision_caso/, [{ resultado: 'observado' }]],
  ]);
  await assert.rejects(CasoService.activar('c1'), /última revisión clínica aprobada/);
});

test('CP029 un caso completo y aprobado pasa a "activo"', async () => {
  const bd = simularBD([
    [/^SELECT \* FROM caso/, [{ ...casoFalso, estado: 'revisado' }]],
    [/^SELECT \* FROM imagen/, [{ licencia_verificada: true, desidentificada_verificada: true }]],
    [/FROM revision_caso/, [{ resultado: 'aprobado' }]],
  ]);
  assert.deepEqual(await CasoService.activar('c1'), { id: 'c1', estado: 'activo' });
  assert.ok(bd.hubo(/UPDATE caso SET estado = 'activo'/));
});

test('CP030 y CP038 iniciar práctica exige aceptar avisos y registra la aceptación', async () => {
  const bd = simularBD([[/SELECT 1 FROM caso/, [{ ok: 1 }]]]);
  const s = new SesionService(tutorOk);
  await assert.rejects(s.iniciar(usuario, 'c1', false), (e) => e.status === 400);
  assert.ok((await s.iniciar(usuario, 'c1', true)).id);
  assert.ok(bd.hubo(/INSERT INTO sesion/) && bd.hubo(/INSERT INTO aceptacion_aviso/));
});

test('CP032 una sesión ya evaluada no admite otra evaluación', async () => {
  const { bd } = baseSesion('evaluada');
  await assert.rejects(new SesionService(tutorOk).evaluar('s1', usuario), (e) => e.status === 409);
  assert.ok(!bd.hubo(/INSERT INTO evaluacion/));
});

test('CP034 y CP039 recorrido completo: evaluación guardada y métrica "ok"', async () => {
  const { bd } = baseSesion('decision_registrada');
  await new SesionService(tutorOk).evaluar('s1', usuario);
  await espera();
  const metrica = bd.log.find((q) => /INSERT INTO metrica_sesion/.test(q.sql));
  assert.ok(bd.hubo(/INSERT INTO evaluacion/));
  assert.deepEqual(metrica.params.slice(1), ['s1', 12, 'ok']);
});

test('CP035 si falla el guardado de la métrica se registra el error', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  simularBD([[/INSERT INTO metrica_sesion/, () => { throw new Error('disco lleno'); }]]);
  eventos.emit('sesion.evaluada', { sesionId: 's1', tiempoMs: 5 });
  await espera();
  assert.match(log.mock.calls[0].arguments.join(' '), /no se pudo guardar/);
});

test('Seguridad: un estudiante no puede ver la sesión de otro', async () => {
  baseSesion('iniciada');
  await assert.rejects(new SesionService(tutorOk).detalle('s1', { id: 'otro', rol: 'estudiante' }), (e) => e.status === 403);
});
