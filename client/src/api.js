export async function api(
  path,
  { method = 'GET', body } = {}
) {
  const token = localStorage.getItem('token');

  const esAutenticacion = path.startsWith('/auth/');

  const headers = {
    'Content-Type': 'application/json'
  };

  // Enviar JWT solamente a rutas protegidas
  if (token && !esAutenticacion) {
    headers.Authorization = `Bearer ${token}`;
  }

  let r;

  try {
    r = await fetch('/api' + path, {
      method,
      headers,
      cache: 'no-store',
      body: body === undefined
        ? undefined
        : JSON.stringify(body)
    });
  } catch {
    throw new Error(
      'No fue posible conectar con el servidor. Verifica tu conexión.'
    );
  }

  const data = await r.json().catch(() => ({}));

  if (!r.ok) {

    // Eliminar sesiones invalidas o expiradas
    if (r.status === 401 && !esAutenticacion) {
      localStorage.removeItem('token');
      localStorage.removeItem('usuario');

      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }

    const e = new Error(
      data.error || 'Error inesperado'
    );

    e.status = r.status;

    e.intentosRestantes = data.intentosRestantes;

    e.bloqueado = data.bloqueado === true;

    e.data = data;

    throw e;
  }

  return data;
}