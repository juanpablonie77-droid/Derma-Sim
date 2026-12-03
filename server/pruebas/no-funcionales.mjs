// Rendimiento, carga, estrés y seguridad básica. Ejecutar SOLO contra tu entorno local.
const BASE = process.env.API_URL || 'http://localhost:3000/api';

async function medir(nombre, total, concurrencia) {
  const tiempos = []; let errores = 0, enviadas = 0;
  const inicio = Date.now();
  await Promise.all(Array.from({ length: concurrencia }, async () => {
    while (enviadas < total) {
      enviadas++;
      const t0 = performance.now();
      try { const r = await fetch(`${BASE}/avisos`); await r.text(); if (!r.ok) errores++; }
      catch { errores++; }
      tiempos.push(performance.now() - t0);
    }
  }));
  tiempos.sort((a, b) => a - b);
  console.table([{
    prueba: nombre, solicitudes: total, concurrencia, errores,
    promedio_ms: Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length),
    p95_ms: Math.round(tiempos[Math.floor(tiempos.length * 0.95)]),
    max_ms: Math.round(tiempos.at(-1)),
    req_por_seg: Math.round(total / ((Date.now() - inicio) / 1000))
  }]);
}

async function seguridad() {
  const caso = async (nombre, esperado, ruta, opciones) => {
    const r = await fetch(BASE + ruta, opciones);
    console.log(`${r.status === esperado ? 'OK   ' : 'FALLA'} ${nombre}: esperado ${esperado}, obtenido ${r.status}`);
  };
  const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await caso('Sin token', 401, '/casos');
  await caso('Token falsificado', 401, '/casos', { headers: { authorization: 'Bearer abc.def.ghi' } });
  await caso('Inyección SQL en el correo', 401, '/auth/login', json({ correo: "' OR 1=1 --", clave: 'x1234567' }));
  await caso('Correo con tipo inválido', 400, '/auth/login', json({ correo: 123, clave: 'x1234567' }));
  await caso('Token de recuperación falso', 400, '/auth/restablecer', json({ token: 'falso', clave: 'x1234567' }));
}

console.log('--- RENDIMIENTO ---'); await medir('Rendimiento', 20, 1);
console.log('--- CARGA ---');       await medir('Carga', 200, 20);
console.log('--- ESTRÉS ---');      await medir('Estrés', 1000, 100);
console.log('--- SEGURIDAD ---');   await seguridad();
