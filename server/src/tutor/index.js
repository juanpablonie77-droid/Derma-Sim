
// Subsistema del tutor de IA:
// Adapter, Factory Method, Strategy, Decorator y Builder

import { ErrorIANoDisponible } from '../errores.js';

// ==========================================
// CONSTRUCTOR DEL PROMPT
// ==========================================

export class PromptBuilder {
  constructor() {
    this.partes = [];
    this.tieneReferencia = false;
  }

  conCaso(c) {
    const historia = c.historia_simulada || c.historia_clinica;

    this.partes.push(
      `Caso clínico (ESCENARIO SIMULADO PARA FINES EDUCATIVOS): ${historia}`
    );

    return this;
  }

  conDecision(d) {
    this.partes.push(
      `Decisión del estudiante: ${d.diagnostico}`
    );

    this.partes.push(
      `Justificación del estudiante: ${d.hipotesis || 'No proporcionada'}`
    );

    return this;
  }

  conReferencia(dx) {
    this.partes.push(
      `Diagnóstico de referencia: ${dx}`
    );

    this.tieneReferencia = true;
    return this;
  }

  // Incorporar los resultados de DERMA-SIM CNN V3
  conPrediccionCNN(prediccion) {
    if (!prediccion) return this;

    this.partes.push(`
RESULTADOS DEL MODELO DE VISIÓN ARTIFICIAL DERMA-SIM CNN V3

Arquitectura: ${prediccion.arquitectura}
Modelo: ${prediccion.modelo}
Clase predicha: ${prediccion.prediccion}
Confianza: ${prediccion.confianza}%

Probabilidades por clase:
${JSON.stringify(prediccion.probabilidades, null, 2)}

INSTRUCCIONES:
- Utiliza los resultados de la CNN como apoyo educativo.
- Contrasta la predicción con la historia clínica.
- Compara los resultados con la hipótesis del estudiante.
- Explica las coincidencias y diferencias entre los resultados.
- No interpretes la confianza como certeza diagnóstica.
- No presentes la predicción como diagnóstico médico definitivo.
`);

    return this;
  }

  conInstrucciones(t) {
    this.partes.push(t);
    return this;
  }

  build() {
    if (!this.tieneReferencia) {
      throw new Error('Falta el diagnóstico de referencia');
    }

    return this.partes.join('\n');
  }
}

// ==========================================
// ESTRATEGIAS DE RETROALIMENTACIÓN
// ==========================================

export class RetroExplicable {
  armarInstrucciones({ caso }) {
    return `
Evalúa la decisión del estudiante frente al diagnóstico
de referencia "${caso.diagnostico_referencia}".

Explica la evidencia clínica y visual, teniendo en cuenta
los resultados proporcionados por la CNN cuando estén disponibles.

Compara la hipótesis del estudiante con la predicción del modelo.

Ofrece retroalimentación clara, educativa y fundamentada.

Uso exclusivamente educativo. No constituye un diagnóstico médico.
`;
  }
}

export class RetroBreve {
  armarInstrucciones() {
    return 'Indica en tres frases si acertó y cuál fue la pista principal, considerando los resultados de la CNN si están disponibles.';
  }
}

// ==========================================
// CLIENTE SIMULADO
// ==========================================

export class ClienteSimulado {
  nombre = 'tutor-simulado';

  async completar(prompt) {
    const d = (
      prompt.match(/Decisión del estudiante: (.*)/)?.[1] ?? ''
    ).trim().toLowerCase();

    const r = (
      prompt.match(/Diagnóstico de referencia: (.*)/)?.[1] ?? ''
    ).trim();

    const rl = r.toLowerCase();

    const veredicto =
      d === rl
        ? 'correcto'
        : d && (rl.includes(d) || d.includes(rl))
          ? 'parcial'
          : 'incorrecto';

    return {
      veredicto,
      texto: `[Respuesta simulada] El diagnóstico de referencia es "${r}". Tu hipótesis fue "${d}".`,
      evidencia: 'Evidencia simulada: asimetría, bordes y variación de color.'
    };
  }
}

// ==========================================
// CLIENTE GEMINI
// ==========================================

export class ClienteGemini {
  constructor({
    clave,
    modelo = 'gemini-3.5-flash-lite',
    timeoutMs = 30000
  }) {
    Object.assign(this, { clave, modelo, timeoutMs });
  }

  get nombre() {
    return this.modelo;
  }

  async completar(prompt) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.modelo}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': this.clave
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: `
Eres un tutor de dermatología para estudiantes.

Tu función es proporcionar orientación exclusivamente educativa.

Recibes:
1. La historia clínica del caso.
2. La hipótesis diagnóstica del estudiante.
3. El diagnóstico de referencia.
4. Los resultados de DERMA-SIM CNN V3, cuando estén disponibles.

Debes analizar conjuntamente la información clínica y los resultados
de la CNN.

Explica:
- Si la hipótesis del estudiante coincide con la referencia.
- Qué aporta la predicción de la CNN.
- Qué coincidencias o diferencias existen.
- Qué aspectos debe aprender el estudiante.

La CNN es una herramienta de apoyo educativo y no un sistema
de diagnóstico médico definitivo.

No diagnostiques pacientes reales ni sustituyas a profesionales.

Responde únicamente un objeto JSON válido con:
veredicto (correcto, parcial o incorrecto),
texto y evidencia (cadenas de texto).
`
              }]
            },

            contents: [{
              role: 'user',
              parts: [{ text: prompt }]
            }],

            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.2,
              maxOutputTokens: 700
            }
          })
        }
      );

      if (!r.ok) {
        const estado =
          r.status === 429
            ? 'limite'
            : r.status === 401 || r.status === 403
              ? 'configuracion'
              : 'error';

        throw new ErrorIANoDisponible(
          `Gemini respondió HTTP ${r.status}`,
          estado
        );
      }

      const data = await r.json();

      const texto = data.candidates?.[0]?.content?.parts
        ?.map(p => p.text ?? '')
        .join('')
        .trim();

      if (!texto) {
        throw new ErrorIANoDisponible(
          'Gemini no devolvió contenido',
          'respuesta_vacia'
        );
      }

      const resultado = JSON.parse(texto);

      if (
        !['correcto', 'parcial', 'incorrecto'].includes(resultado.veredicto) ||
        typeof resultado.texto !== 'string'
      ) {
        throw new ErrorIANoDisponible(
          'Gemini devolvió un formato inesperado',
          'respuesta_invalida'
        );
      }

      return resultado;

    } catch (e) {
      if (e instanceof ErrorIANoDisponible) throw e;

      throw new ErrorIANoDisponible(
        e.message,
        e.name === 'TimeoutError'
          ? 'tiempo_agotado'
          : 'error'
      );
    }
  }
}

// ==========================================
// CLIENTE HTTP ALTERNATIVO
// ==========================================

export class ClienteHTTP {
  constructor({
    url = 'https://api.anthropic.com/v1/messages',
    clave,
    modelo,
    timeoutMs = 30000
  }) {
    Object.assign(this, { url, clave, modelo, timeoutMs });
  }

  get nombre() {
    return this.modelo;
  }

  async completar(prompt) {
    try {
      const r = await fetch(this.url, {
        method: 'POST',
        signal: AbortSignal.timeout(this.timeoutMs),

        headers: {
          'content-type': 'application/json',
          'x-api-key': this.clave,
          'anthropic-version': '2023-06-01'
        },

        body: JSON.stringify({
          model: this.modelo,
          max_tokens: 1000,

          system: 'Eres un tutor de dermatología para estudiantes. Uso exclusivamente educativo; no emites diagnósticos clínicos. Responde SOLO con JSON: {"veredicto":"correcto|parcial|incorrecto","texto":"...","evidencia":"..."}',

          messages: [{
            role: 'user',
            content: prompt
          }]
        })
      });

      if (!r.ok) {
        throw new ErrorIANoDisponible(`HTTP ${r.status}`);
      }

      const data = await r.json();

      const txt = data.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('')
        .replace(/```json|```/g, '')
        .trim();

      return JSON.parse(txt);

    } catch (e) {
      if (e instanceof ErrorIANoDisponible) throw e;

      throw new ErrorIANoDisponible(
        e.message,
        e.name === 'TimeoutError'
          ? 'tiempo_agotado'
          : 'error'
      );
    }
  }
}

// ==========================================
// ADAPTADOR DEL TUTOR IA
// ==========================================

export class TutorIAAdapter {
  constructor({ cliente, estrategia }) {
    this.cliente = cliente;
    this.estrategia = estrategia;
  }

  async evaluar(caso, decision, prediccionCNN = null) {
    const builder = new PromptBuilder()
      .conCaso(caso)
      .conDecision(decision)
      .conReferencia(caso.diagnostico_referencia);

    if (prediccionCNN) {
      builder.conPrediccionCNN(prediccionCNN);
    }

    builder.conInstrucciones(
      this.estrategia.armarInstrucciones({ caso })
    );

    const prompt = builder.build();

    const r = await this.cliente.completar(prompt);

    if (!r?.veredicto || !r?.texto) {
      throw new ErrorIANoDisponible(
        'Respuesta incompleta del tutor'
      );
    }

    return {
      resultado: r.veredicto,
      retroalimentacion: r.texto,
      evidencia: r.evidencia ?? '',
      modelo: this.cliente.nombre
    };
  }
}

// ==========================================
// DECORADOR DE MÉTRICAS
// ==========================================

export class TutorMetricasDecorator {
  constructor(interno) {
    this.interno = interno;
  }

  async evaluar(caso, decision, prediccionCNN = null) {
    const t0 = Date.now();

    const r = await this.interno.evaluar(
      caso,
      decision,
      prediccionCNN
    );

    r.tiempoMs = Date.now() - t0;

    return r;
  }
}

// ==========================================
// FACTORY METHOD
// ==========================================

export class TutorFactory {
  crearCliente() {
    throw new Error('Lo define cada fábrica concreta');
  }

  crear(config = {}) {
    const estrategia =
      config.retro === 'breve'
        ? new RetroBreve()
        : new RetroExplicable();

    return new TutorMetricasDecorator(
      new TutorIAAdapter({
        cliente: this.crearCliente(config),
        estrategia
      })
    );
  }
}

export class TutorFactoryReal extends TutorFactory {
  crearCliente(c) {
    return new ClienteHTTP({
      clave: c.claveIA,
      modelo: c.modelo,
      timeoutMs: c.timeoutMs
    });
  }
}

export class TutorFactoryGemini extends TutorFactory {
  crearCliente(c) {
    return new ClienteGemini({
      clave: c.claveIA,
      modelo: c.modelo || 'gemini-3.5-flash-lite',
      timeoutMs: c.timeoutMs
    });
  }
}

export class TutorFactorySimulado extends TutorFactory {
  crearCliente() {
    return new ClienteSimulado();
  }
}

// ==========================================
// SELECCIÓN DEL PROVEEDOR IA
// ==========================================

export const fabricaDesdeEntorno = (env) => {
  if (
    env.GEMINI_API_KEY &&
    env.IA_PROVIDER !== 'anthropic'
  ) {
    return new TutorFactoryGemini();
  }

  if (env.IA_API_KEY) {
    return new TutorFactoryReal();
  }

  return new TutorFactorySimulado();
};
