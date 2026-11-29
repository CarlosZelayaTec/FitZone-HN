import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { consultarEntrenador, ErrorApi, guardarRutina } from '../services/api.ts';
import { obtenerAtributosEnlaceMarkdown } from './enlacesMarkdown';
import type { MensajeEntrenador, PerfilEntrenador, RutinaFirmada } from '../services/api.ts';

const MENSAJE_BIENVENIDA = '¡Hola! Soy FitZone AI. Puedo orientarte sobre entrenamiento y ayudarte a encontrar beneficios, membresías, sedes, contacto y el proceso de inscripción en FITZONE-HN. ¿Qué necesitas?';
const MAX_HISTORIAL_MENSAJES = 60;
const MAX_TEXTO_HISTORIAL = 6000;
const MAX_CARACTERES_HISTORIAL = 12000;

const componentesMarkdown: Components = {
  h1: ({ ...props }) => <h1 className="mb-3 mt-4 text-lg font-black leading-snug text-yellow-200 first:mt-0" {...props} />,
  h2: ({ ...props }) => <h2 className="mb-2 mt-4 text-base font-extrabold leading-snug text-yellow-200 first:mt-0" {...props} />,
  h3: ({ ...props }) => <h3 className="mb-2 mt-3 text-sm font-bold leading-snug text-yellow-100 first:mt-0" {...props} />,
  h4: ({ ...props }) => <h4 className="mb-2 mt-3 text-sm font-bold leading-snug text-yellow-100 first:mt-0" {...props} />,
  h5: ({ ...props }) => <h5 className="mb-2 mt-3 text-sm font-semibold leading-snug text-gray-100 first:mt-0" {...props} />,
  h6: ({ ...props }) => <h6 className="mb-2 mt-3 text-xs font-semibold uppercase leading-snug tracking-wide text-yellow-100 first:mt-0" {...props} />,
  p: ({ ...props }) => <p className="my-3 leading-6 first:mt-0 last:mb-0" {...props} />,
  ul: ({ ...props }) => <ul className="my-3 list-disc space-y-1 pl-5 marker:text-yellow-300" {...props} />,
  ol: ({ ...props }) => <ol className="my-3 list-decimal space-y-1 pl-5 marker:font-bold marker:text-yellow-300" {...props} />,
  li: ({ ...props }) => <li className="break-words pl-1 leading-6" {...props} />,
  strong: ({ ...props }) => <strong className="font-bold text-yellow-100" {...props} />,
  a: ({ href, ...props }) => <a
    {...props}
    href={href}
    {...obtenerAtributosEnlaceMarkdown(href)}
    className="break-all text-yellow-200 underline decoration-yellow-400/60 underline-offset-2 hover:text-yellow-100"
  />,
  blockquote: ({ ...props }) => <blockquote className="my-3 border-l-2 border-yellow-400/70 pl-3 text-gray-300" {...props} />,
  pre: ({ ...props }) => <pre className="my-3 max-w-full overflow-x-auto rounded-lg border border-white/10 bg-black/60 p-3 text-xs leading-5" {...props} />,
  code: ({ ...props }) => <code className="break-words rounded bg-black/40 px-1 py-0.5 font-mono text-yellow-100" {...props} />,
  table: ({ children, ...props }) => <div className="my-3 max-w-full overflow-x-auto"><table className="w-full border-collapse text-left text-xs" {...props}>{children}</table></div>,
  th: ({ ...props }) => <th className="border border-zinc-700 bg-black/40 px-2 py-1.5 font-bold text-yellow-200" {...props} />,
  td: ({ ...props }) => <td className="border border-zinc-700 px-2 py-1.5 align-top" {...props} />,
  hr: ({ ...props }) => <hr className="my-4 border-zinc-700" {...props} />,
};

type SolicitudEntrenador = {
  message: string;
  history: MensajeEntrenador[];
  profile: PerfilEntrenador;
};

type MensajeChat = MensajeEntrenador & {
  id: number;
  parentId?: number;
  rutina?: RutinaFirmada;
  cuentaRutina?: string;
  error?: string;
  retryUntil?: number;
  solicitud?: SolicitudEntrenador;
};

function crearHistorial(mensajes: MensajeChat[]): MensajeEntrenador[] {
  const respuestas = new Map<number, string>();
  for (const item of mensajes) {
    if (item.role === 'model' && item.parentId !== undefined) respuestas.set(item.parentId, item.text);
  }

  const turnos = mensajes.flatMap((item) => {
    if (item.role !== 'user' || item.solicitud) return [];
    const respuesta = respuestas.get(item.id);
    if (!respuesta) return [];
    return [[
      { role: 'user' as const, text: item.text.slice(0, MAX_TEXTO_HISTORIAL) },
      { role: 'model' as const, text: respuesta.slice(0, MAX_TEXTO_HISTORIAL) },
    ]];
  });

  const historial: MensajeEntrenador[] = [];
  let totalCaracteres = 0;
  for (let index = turnos.length - 1; index >= 0; index -= 1) {
    const turno = turnos[index];
    const caracteresTurno = turno[0].text.length + turno[1].text.length;
    if (historial.length + turno.length > MAX_HISTORIAL_MENSAJES ||
        totalCaracteres + caracteresTurno > MAX_CARACTERES_HISTORIAL) break;
    historial.unshift(...turno);
    totalCaracteres += caracteresTurno;
  }
  return historial;
}

export default function FitZoneAI({ token }: { token?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [peso, setPeso] = useState('');
  const [dias, setDias] = useState('');
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [guardado, setGuardado] = useState<Record<number, string>>({});
  const [ahora, setAhora] = useState(() => Date.now());
  const botonRef = useRef<HTMLButtonElement>(null);
  const entradaRef = useRef<HTMLTextAreaElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const solicitudRef = useRef<AbortController | null>(null);
  const contadorMensajesRef = useRef(0);
  const esperaHasta = mensajes.reduce((mayor, item) => Math.max(mayor, item.retryUntil || 0), 0);
  const segundosEspera = Math.max(0, Math.ceil((esperaHasta - ahora) / 1000));

  useEffect(() => {
    if (abierto) entradaRef.current?.focus();
  }, [abierto]);

  useEffect(() => {
    if (esperaHasta <= Date.now()) return;
    const timer = window.setInterval(() => {
      const actual = Date.now();
      setAhora(actual);
      if (actual >= esperaHasta) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [esperaHasta]);

  useEffect(() => {
    listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight, behavior: 'smooth' });
  }, [mensajes, ocupado]);

  useEffect(() => () => solicitudRef.current?.abort(), []);

  async function guardar(item: MensajeChat) {
    if (!token || token !== item.cuentaRutina || !item.rutina) return;
    setGuardado(actual => ({ ...actual, [item.id]: 'Guardando…' }));
    try {
      await guardarRutina(token, item.rutina, item.text);
      setGuardado(actual => ({ ...actual, [item.id]: 'Rutina guardada' }));
    } catch {
      setGuardado(actual => ({ ...actual, [item.id]: 'No se pudo guardar. Puedes reintentar.' }));
    }
  }

  function cerrar() {
    if (ocupado) return;
    setAbierto(false);
    botonRef.current?.focus();
  }

  function manejarTecla(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') cerrar();
  }

  async function procesarConsulta(solicitud: SolicitudEntrenador, mensajeId: number) {
    if (ocupado || solicitudRef.current || esperaHasta > ahora) return;
    const controller = new AbortController();
    solicitudRef.current = controller;
    setOcupado(true);
    setMensajes((actuales) => actuales.map((item) => {
      if (item.id !== mensajeId) return item;
      const reintentando = { ...item, error: undefined };
      delete reintentando.retryUntil;
      return reintentando;
    }));

    try {
      const respuesta = await consultarEntrenador(solicitud.message, solicitud.history, solicitud.profile, controller.signal, token);
      if (controller.signal.aborted) return;
      const mensajeRespuesta: MensajeChat = {
        id: ++contadorMensajesRef.current,
        parentId: mensajeId,
        role: 'model',
        text: respuesta.reply,
        rutina: respuesta.rutina,
        cuentaRutina: respuesta.rutina ? token : undefined,
      };
      setMensajes((actuales) => {
        const actualizados = actuales.map((item) => {
          if (item.id !== mensajeId) return item;
          const enviado = { ...item };
          delete enviado.error;
          delete enviado.solicitud;
          delete enviado.retryUntil;
          return enviado;
        });
        return [...actualizados, mensajeRespuesta];
      });
    } catch (fallo) {
      if (controller.signal.aborted) return;
      const mensajeError = fallo instanceof Error ? fallo.message : 'No se pudo conectar con FitZone AI. Inténtalo de nuevo.';
      const retryAfterMs = fallo instanceof ErrorApi && fallo.status === 429 ? fallo.retryAfterMs : 0;
      setMensajes((actuales) => actuales.map((item) => item.id === mensajeId
        ? {
          ...item,
          error: mensajeError,
          solicitud,
          ...(retryAfterMs > 0 && { retryUntil: Date.now() + retryAfterMs }),
        }
        : item));
    } finally {
      if (solicitudRef.current === controller) solicitudRef.current = null;
      if (!controller.signal.aborted) setOcupado(false);
    }
  }

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const consulta = mensaje.trim();
    if (!consulta || ocupado || solicitudRef.current || esperaHasta > ahora || consulta.length > 500) return;

    const perfil: PerfilEntrenador = {
      ...(objetivo.trim() && { goal: objetivo.trim() }),
      ...(peso && { weightKg: Number(peso) }),
      ...(dias && { availableDays: Number(dias) }),
    };
    const solicitud: SolicitudEntrenador = {
      message: consulta,
      history: crearHistorial(mensajes),
      profile: perfil,
    };
    const mensajeId = ++contadorMensajesRef.current;
    const mensajeUsuario: MensajeChat = { id: mensajeId, role: 'user', text: consulta };
    setMensajes((actuales) => [...actuales, mensajeUsuario]);
    setMensaje('');
    await procesarConsulta(solicitud, mensajeId);
  }

  function reintentar(solicitud: SolicitudEntrenador, mensajeId: number) {
    void procesarConsulta({ ...solicitud, history: crearHistorial(mensajes) }, mensajeId);
  }

  const conversacion = mensajes.length > 0;

  return <>
    {abierto && <section
      id="fitzone-ai-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="fitzone-ai-titulo"
      onKeyDown={manejarTecla}
      className="fixed inset-x-3 bottom-24 z-40 flex h-[min(44rem,calc(100dvh-8rem))] flex-col overflow-hidden rounded-3xl border border-yellow-400/40 bg-zinc-950 text-white shadow-[0_0_60px_#000c,0_0_24px_#facc1520] sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[min(25rem,calc(100vw-3rem))]"
    >
      <header className="flex items-center justify-between gap-3 border-b border-yellow-400/20 bg-gradient-to-r from-zinc-900 to-black px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-yellow-400 text-black shadow-[0_0_20px_#facc1540]">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg>
          </span>
          <div className="min-w-0">
            <h2 id="fitzone-ai-titulo" className="truncate text-base font-black tracking-wide text-yellow-300">FitZone AI</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-400"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-green-400" /> Entrenamiento y atención al cliente</p>
          </div>
        </div>
        <button type="button" onClick={cerrar} aria-label="Cerrar FitZone AI" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-gray-300 transition hover:border-yellow-400 hover:text-yellow-200 focus-visible:outline-2 focus-visible:outline-yellow-300">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <details className="group border-b border-white/10 bg-black/40 px-4 py-3 sm:px-5">
        <summary className="cursor-pointer list-none text-xs font-bold text-yellow-200 marker:hidden focus-visible:outline-2 focus-visible:outline-yellow-300">
          <span className="flex items-center justify-between gap-3">
            <span>PERSONALIZA TU RECOMENDACIÓN <span className="font-normal text-gray-500">(opcional)</span></span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="col-span-2 text-xs font-medium text-gray-300">¿Cuál es tu objetivo?
            <input value={objetivo} onChange={(event) => setObjetivo(event.target.value)} maxLength={160} placeholder="Ej. ganar fuerza, mejorar resistencia" className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/15" />
          </label>
          <label className="text-xs font-medium text-gray-300">Peso (kg)
            <input type="number" inputMode="decimal" min="25" max="300" step="0.1" value={peso} onChange={(event) => setPeso(event.target.value)} placeholder="Opcional" className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/15" />
          </label>
          <label className="text-xs font-medium text-gray-300">Días por semana
            <input type="number" inputMode="numeric" min="1" max="7" step="1" value={dias} onChange={(event) => setDias(event.target.value)} placeholder="1–7" className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/15" />
          </label>
          <p className="col-span-2 text-[11px] leading-4 text-gray-500">Comparte solo lo que quieras; estos datos se envían a Google Gemini para responder y no se guardan en la base de datos.</p>
        </div>
      </details>

      <div ref={listaRef} aria-live="polite" aria-relevant="additions text" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-[radial-gradient(ellipse_at_top,rgba(250,204,21,0.05),transparent_65%)] px-4 py-5 sm:px-5">
        {!conversacion && <div className="flex justify-start">
          <p className="max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tl-sm border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm leading-6 text-gray-100">{MENSAJE_BIENVENIDA}</p>
        </div>}
        {mensajes.map((item) => <div key={item.id}>
          <div className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {item.role === 'user'
              ? <p className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-yellow-400 px-4 py-3 text-sm font-medium leading-6 text-black">{item.text}</p>
              : <div className="max-w-[90%] min-w-0 overflow-hidden rounded-2xl rounded-tl-sm border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm leading-6 text-gray-100 [&>*:first-child]:mt-0">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={componentesMarkdown} urlTransform={defaultUrlTransform} skipHtml>{item.text}</ReactMarkdown>
                {item.rutina && token && item.cuentaRutina === token && <div className="mt-3">
                  <button type="button" onClick={() => void guardar(item)} disabled={guardado[item.id] === 'Guardando…' || guardado[item.id] === 'Rutina guardada'} className="rounded-lg border border-yellow-400/50 px-3 py-2 font-bold text-yellow-200 disabled:opacity-50">Guardar rutina</button>
                  {guardado[item.id] && <p role="status" className="mt-1 text-xs text-yellow-100">{guardado[item.id]}</p>}
                </div>}
              </div>}
          </div>
          {item.error && <div className="mt-2 flex justify-end">
            <div className="max-w-[90%] rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs leading-5 text-red-100">
              <p role="alert">{item.error}</p>
              {item.retryUntil && ahora < item.retryUntil && <p className="mt-1 text-yellow-100">Espera {Math.ceil((item.retryUntil - ahora) / 1000)} s antes de reintentar.</p>}
              {item.solicitud && <button type="button" disabled={ocupado || segundosEspera > 0} onClick={() => { if (item.solicitud) reintentar(item.solicitud, item.id); }} className="mt-2 font-bold text-yellow-200 underline decoration-yellow-200/50 underline-offset-2 disabled:cursor-wait disabled:opacity-60">Reintentar</button>}
            </div>
          </div>}
        </div>)}
        {ocupado && <div role="status" className="flex justify-start"><p className="rounded-2xl rounded-tl-sm border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-yellow-200">FitZone AI está preparando tu respuesta…</p></div>}
      </div>

      <form onSubmit={enviar} className="border-t border-white/10 bg-black p-3 sm:p-4">
        <div className="flex items-end gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 p-2 transition focus-within:border-yellow-400 focus-within:ring-2 focus-within:ring-yellow-400/15">
          <label htmlFor="fitzone-ai-mensaje" className="sr-only">Escribe tu consulta para FitZone AI</label>
          <textarea
            id="fitzone-ai-mensaje"
            ref={entradaRef}
            rows={1}
            maxLength={500}
            value={mensaje}
            onChange={(event) => setMensaje(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
            placeholder="Entrenamiento, sedes, membresías…"
            className="max-h-24 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-zinc-500"
          />
          <button type="submit" disabled={!mensaje.trim() || ocupado || segundosEspera > 0} aria-label="Enviar mensaje" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow-400 text-black transition hover:bg-yellow-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-500">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] leading-4 text-gray-500">Orientación general, no sustituye el consejo de profesionales de salud.</p>
      </form>
    </section>}

    <button
      ref={botonRef}
      type="button"
      aria-expanded={abierto}
      aria-controls={abierto ? 'fitzone-ai-panel' : undefined}
      onClick={() => setAbierto((actual) => !actual)}
      className="fixed right-4 bottom-4 z-50 inline-flex min-h-14 items-center gap-2.5 rounded-full border border-yellow-200/80 bg-gradient-to-br from-yellow-200 via-yellow-400 to-amber-500 px-5 text-sm font-black text-black shadow-[0_8px_30px_#0009,0_0_24px_#facc1535] transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-200 motion-reduce:transform-none sm:right-6 sm:bottom-6"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg>
      FitZone AI
    </button>
  </>;
}
