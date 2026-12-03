import 'dotenv/config';
import jwt from 'jsonwebtoken';

export const SECRET = process.env.JWT_SECRET;

if (!SECRET || SECRET.length < 32) {
  throw new Error(
    'JWT_SECRET debe tener al menos 32 caracteres'
  );
}

// Autenticacion obligatoria con doble factor
export function autenticar(req, res, next) {
  const h = req.headers.authorization || '';

  try {
    const token = h.startsWith('Bearer ')
      ? h.slice(7)
      : '';

    const usuario = jwt.verify(token, SECRET, {
      algorithms: ['HS256']
    });

    if (
      usuario.mfa !== true ||
      typeof usuario.id !== 'string' ||
      !['estudiante', 'revisor'].includes(usuario.rol)
    ) {
      return res.status(401).json({
        error: 'Debes iniciar sesion con doble factor'
      });
    }

    req.usuario = usuario;

  } catch {
    return res.status(401).json({
      error: 'No autenticado o sesion expirada'
    });
  }

  next();
}

// Control de roles
export const requerirRol = (...roles) =>
  (req, res, next) =>
    roles.includes(req.usuario?.rol)
      ? next()
      : res.status(403).json({
          error: 'Rol no autorizado'
        });

// Validacion de solicitudes
export const validar = (esquema) =>
  (req, res, next) => {
    const e = esquema(req.body ?? {});

    return e
      ? res.status(400).json({ error: e })
      : next();
  };

// Limite de solicitudes
const ventanas = new Map();

export const limitarUso = (
  max = 30,
  ms = 60000
) => (req, res, next) => {

  const k = `${req.path}:${req.usuario?.id ?? req.ip}`;
  const ahora = Date.now();

  const a = (ventanas.get(k) ?? [])
    .filter((t) => ahora - t < ms);

  if (a.length >= max) {
    return res.status(429).json({
      error: 'Demasiadas solicitudes, intenta mas tarde'
    });
  }

  a.push(ahora);
  ventanas.set(k, a);

  next();
};