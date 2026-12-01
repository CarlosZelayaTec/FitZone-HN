export type Usuario = { id: string | number; nombre: string; email: string; rol: string };
export type Sesion = { token: string; usuario: Usuario };
export type MensajeEntrenador = { role: 'user' | 'model'; text: string };
export type PerfilEntrenador = { goal?: string; weightKg?: number; availableDays?: number };

// En desarrollo usa la API local; en un despliegue sin configuración, el mismo origen.
const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/api' : '/api')).replace(/\/+$/, '');
const CLAVE_TOKEN = 'fitzone-hn:token:v1';
let tokenEnMemoria: string | null = null;

try {
  tokenEnMemoria = sessionStorage.getItem(CLAVE_TOKEN);
} catch { /* Almacenamiento bloqueado. */ }

export class ErrorApi extends Error {
  status: number;
  retryAfterMs: number;
  constructor(message: string, status = 0, retryAfterMs = 0) {
    super(message);
    this.name = 'ErrorApi';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

function objeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function leerTiempoDeReintento(respuesta: Response, datos: unknown): number {
  if (objeto(datos) && typeof datos.retryAfterSeconds === 'number' && Number.isFinite(datos.retryAfterSeconds)) {
    return Math.max(0, datos.retryAfterSeconds * 1000);
  }
  const cabecera = respuesta.headers.get('Retry-After');
  if (!cabecera) return 0;
  const segundos = Number(cabecera);
  if (Number.isFinite(segundos)) return Math.max(0, segundos * 1000);
  const fecha = Date.parse(cabecera);
  return Number.isNaN(fecha) ? 0 : Math.max(0, fecha - Date.now());
}

function esUsuario(valor: unknown): valor is Usuario {
  return objeto(valor) && ((typeof valor.id === 'number' && Number.isFinite(valor.id)) || (typeof valor.id === 'string' && valor.id.length > 0))
    && typeof valor.nombre === 'string' && valor.nombre.trim().length > 0
    && typeof valor.rol === 'string' && typeof valor.email === 'string'
    && (valor.email.includes('@') || (valor.rol === 'admin' && valor.email.trim().length > 0));
}

async function solicitar(ruta: string, opciones: RequestInit, signal?: AbortSignal, timeoutMs = 12000): Promise<unknown> {
  const controller = new AbortController();
  const cancelar = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', cancelar, { once: true });
  const timeout = setTimeout(cancelar, timeoutMs);
  try {
    const respuesta = await fetch(`${apiBase}${ruta}`, { ...opciones, signal: controller.signal, headers: { 'Content-Type': 'application/json', ...opciones.headers } });
    const datos: unknown = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      if ((ruta.startsWith('/inscripciones') || ruta.startsWith('/admin/') || ruta === '/rutinas') && objeto(datos) && typeof datos.message === 'string') {
        throw new ErrorApi(datos.message, respuesta.status);
      }
      if (ruta === '/entrenador') {
        const mensaje = objeto(datos) && typeof datos.message === 'string' ? datos.message : '';
        const alternativa = respuesta.status === 404 ? 'No puedo atender tu consulta en este momento. Vuelve a intentarlo más tarde o contáctanos al +504 9565-3890.'
          : respuesta.status === 429 ? 'Hemos recibido muchas consultas en poco tiempo. Espera un momento y vuelve a intentarlo.'
          : respuesta.status === 503 ? 'La atención por este canal no está disponible temporalmente. Vuelve a intentarlo más tarde o escríbenos a czelayabaca@gmail.com.'
          : respuesta.status === 504 ? 'No pude preparar una respuesta a tiempo. Inténtalo de nuevo o contáctanos al +504 9565-3890.'
          : 'No puedo responder en este momento. Inténtalo de nuevo más tarde o escríbenos a czelayabaca@gmail.com.';
        const retryAfterMs = respuesta.status === 429 ? leerTiempoDeReintento(respuesta, datos) : 0;
        throw new ErrorApi(mensaje || alternativa, respuesta.status, retryAfterMs);
      }

      const mensaje = respuesta.status === 401 ? 'Correo o contraseña incorrectos, o sesión vencida. Inicia sesión nuevamente.'
        : respuesta.status === 409 ? 'Este correo ya está registrado. Inicia sesión con tu cuenta.'
        : respuesta.status === 429 ? 'Hay demasiados intentos. Espera un momento antes de reintentar.'
        : respuesta.status === 503 ? 'FitZone AI no está disponible en este momento. Inténtalo más tarde.'
        : respuesta.status >= 500 ? 'El servidor no pudo completar la operación. Inténtalo más tarde.'
        : respuesta.status === 404 ? 'El servicio solicitado no está disponible. Puedes volver atrás sin perder tu selección.'
        : 'No se pudo completar la solicitud. Revisa los datos e inténtalo nuevamente.';
      throw new ErrorApi(mensaje, respuesta.status);
    }
    if (!objeto(datos)) throw new ErrorApi('El servidor devolvió una respuesta inesperada. No se pudo validar la operación.');
    return datos;
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
    if (error instanceof ErrorApi) throw error;
    if (ruta.startsWith('/admin/')) {
      throw new ErrorApi('No se pudo conectar con el servidor para cargar los datos del panel.');
    }
    throw new ErrorApi(controller.signal.aborted
      ? 'El servidor tardó demasiado en responder. Puedes reintentar sin perder tu selección.'
      : 'No pudimos conectar con el servidor. Comprueba tu conexión o inténtalo más tarde. Tu selección se conserva.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancelar);
  }
}

export async function registrarCuenta(datos: { nombre: string; email: string; password: string }, signal?: AbortSignal): Promise<Usuario> {
  const respuesta = await solicitar('/auth/register', { method: 'POST', body: JSON.stringify(datos) }, signal);
  if (!objeto(respuesta) || !esUsuario(respuesta.usuario)) throw new ErrorApi('No se pudo verificar la respuesta de registro. Antes de reintentar, prueba iniciar sesión con ese correo.');
  return respuesta.usuario;
}

export async function iniciarSesion(email: string, password: string, signal?: AbortSignal): Promise<Sesion> {
  const respuesta = await solicitar('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, signal);
  if (!objeto(respuesta) || typeof respuesta.token !== 'string' || !respuesta.token.trim() || !esUsuario(respuesta.usuario)) {
    throw new ErrorApi('No se pudo verificar la respuesta de inicio de sesión. Inténtalo nuevamente.');
  }
  // El perfil protegido confirma que la API acepta el token recibido.
  const usuario = await consultarPerfil(respuesta.token, signal);
  if (String(usuario.id) !== String(respuesta.usuario.id)) throw new ErrorApi('La sesión recibida no corresponde al usuario. Inicia sesión nuevamente.');
  return { token: respuesta.token, usuario };
}

export async function consultarPerfil(token: string, signal?: AbortSignal): Promise<Usuario> {
  const respuesta = await solicitar('/users/me', { method: 'GET', headers: { Authorization: `Bearer ${token}` } }, signal);
  if (!objeto(respuesta) || !esUsuario(respuesta.usuario)) throw new ErrorApi('No se pudo verificar el perfil de la sesión.');
  return respuesta.usuario;
}

export async function consultarEntrenador(
  message: string,
  history: MensajeEntrenador[],
  profile: PerfilEntrenador,
  signal?: AbortSignal,
  token?: string,
): Promise<{ reply: string; rutina?: RutinaFirmada }> {
  const pageContext = ['inicio', 'beneficios', 'planes', 'sedes', 'contacto']
    .map((id) => {
      const seccion = document.getElementById(id);
      const texto = Array.from(seccion?.children ?? [])
        .filter((elemento): elemento is HTMLElement =>
          elemento instanceof HTMLElement && !elemento.matches('dialog, [aria-hidden="true"]'))
        .map((elemento) => elemento.innerText.trim())
        .filter(Boolean)
        .join('\n');
      return texto ? `#${id}\n${texto}` : '';
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 10000);
  const respuesta = await solicitar(
    '/entrenador',
    { method: 'POST', body: JSON.stringify({ message, history, profile, pageContext }), ...(token && { headers: { Authorization: `Bearer ${token}` } }) },
    signal,
    35000,
  );
  if (!objeto(respuesta) || typeof respuesta.reply !== 'string' || !respuesta.reply.trim()) {
    throw new ErrorApi('FitZone AI devolvió una respuesta inesperada.');
  }
  const rutina = respuesta.rutina;
  return {
    reply: respuesta.reply.trim(),
    ...(objeto(rutina) && typeof rutina.objetivo === 'string' && typeof rutina.firma === 'string'
      ? { rutina: { objetivo: rutina.objetivo, firma: rutina.firma } }
      : {}),
  };
}

export function leerToken(): string | null {
  return tokenEnMemoria;
}

export function conservarToken(token: string | null) {
  tokenEnMemoria = token;
  try {
    if (token) {
      sessionStorage.setItem(CLAVE_TOKEN, token);
    } else {
      sessionStorage.removeItem(CLAVE_TOKEN);
    }
  } catch { /* Almacenamiento bloqueado. */ }
}

export type RutinaFirmada = { objetivo: string; firma: string };
export type RutinaGuardada = { id_rutina: number; objetivo: string; respuesta_ia: string; fecha_generacion: string };
export type Inscripcion = { id: string; estado: string; plan: string; sede: string; precio_mensual: string; orden_pago: string | null;
  fecha_vencimiento: string | null;
  plan_codigo: string;
  sede_codigo: string;
};

async function solicitudCuenta<T>(token: string, ruta: string, datos?: object): Promise<T> {
  const respuesta = await solicitar(ruta, {
    method: datos ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}` },
    ...(datos && { body: JSON.stringify(datos) }),
  }, undefined, 30000);
  return respuesta as T;
}

export const listarRutinas = (token: string) => solicitudCuenta<{ rutinas: RutinaGuardada[] }>(token, '/rutinas');
export const guardarRutina = (token: string, rutina: RutinaFirmada, texto: string) => solicitudCuenta(token, '/rutinas', { ...rutina, texto });
export const listarInscripciones = (token: string) => solicitudCuenta<{ inscripciones: Inscripcion[] }>(token, '/inscripciones');
export const iniciarCheckout = (token: string, datos: object) => solicitudCuenta<{ url: string }>(token, '/inscripciones/checkout', datos);
export const verificarPago = (token: string, orden: string) => solicitudCuenta<{ estado: string }>(token, '/inscripciones/verificar', { orden });
export const cancelarInscripcion = (token: string, id: string) => solicitudCuenta(token, `/inscripciones/${encodeURIComponent(id)}/cancelar`, {});

export const procesarPago = (token: string, datos: {
  sede: string;
  plan: string;
  precio: number;
  ultimos_digitos: string;
}) =>
  solicitudCuenta<{
  id: string;
  estado: string;
  orden: string;
  renovada: boolean;
  fecha_vencimiento: string;
}>(
    token, '/inscripciones/pago-demo', datos
  );


export type PagoHistorial = {
  id_pago: number;
  plan: string;
  monto: string;
  franquicia: string;
  ultimos_digitos: string;
  estado: string;
  fecha_pago: string;
};

export const listarPagos = (token: string) =>
  solicitudCuenta<{ pagos: PagoHistorial[] }>(
    token, '/inscripciones/historial-pagos'
  );

export const cambiarSede = (token: string, sede: string) =>
  solicitudCuenta<{
    id: string;
    sede: string;
    precio_mensual: string;
    fecha_vencimiento: string | null;
  }>(token, '/inscripciones/cambiar-sede', { sede });
export type ClienteAdmin = {
  id: number | string;
  nombre: string;
  fecha_registro: string | null;
  plan: string | null;
  sede: string | null;
  estado: string;
};

export type ResumenAdmin = {
  clientes: ClienteAdmin[];
  membresias: { id: number | string; nombre: string; precio: string }[];
  sedes: { id: number | string; nombre: string; ubicacion: string }[];
};

export async function consultarResumenAdmin(token: string, signal: AbortSignal): Promise<ResumenAdmin> {
  return await solicitar('/admin/resumen', {
    headers: { Authorization: `Bearer ${token}` },
  }, signal) as ResumenAdmin;
}

export async function cerrarSesionServidor(token: string): Promise<void> {
  await solicitar('/auth/logout', {
    method: 'POST',
    headers: { Authorization: "Bearer " + token },
  });
}
