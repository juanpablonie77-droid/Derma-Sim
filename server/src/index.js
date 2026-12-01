
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { router } from './routes.js';
import { inicializarRecuperacion } from './recuperacion.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '100kb' }));

app.use(
  '/imagenes',
  express.static(
    path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/imagenes')
  )
);

app.use('/api', router);

// Servir el frontend Vue en producción
const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../client/dist'
);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use('/imagenes', (req, res) => {
  res.sendStatus(404);
});

app.use(express.static(frontendDist));

app.get('/{*ruta}', (req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'));
});

app.use((err, req, res, next) => {
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const port = process.env.PORT || 3000;

async function iniciarServidor() {
  await inicializarRecuperacion();

  app.listen(port, () => {
    console.log(`Derma-Sim API en http://localhost:${port}`);
  });
}

iniciarServidor().catch((error) => {
  console.error('Error al iniciar Derma-Sim:', error);
  process.exit(1);
});
