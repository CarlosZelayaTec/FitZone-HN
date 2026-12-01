import PagoInscripcion from './PagoInscripcion';
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cancelarInscripcion, listarInscripciones, listarRutinas, verificarPago, listarPagos } from '../services/api.ts';
import type { Inscripcion, RutinaGuardada, PagoHistorial } from '../services/api.ts';

export default function PerfilCuenta({ token }: { token: string }) {
  const [inscripciones, setInscripciones] = useState<Inscripcion[]>([]);
  const [rutinas, setRutinas] = useState<RutinaGuardada[]>([]);
  const [pagos, setPagos] = useState<PagoHistorial[]>([]);
  const [error, setError] = useState('');
  const [estado, setEstado] = useState('');
  const [renovando, setRenovando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    void Promise.allSettled([listarInscripciones(token), listarRutinas(token), listarPagos(token)]).then(([membresias, guardadas, historial]) => {
      if (!activo) return;
      if (historial.status === 'fulfilled') setPagos(historial.value.pagos);
      if (historial.status === 'rejected') setError('No se pudo cargar el historial de pagos.');
      if (membresias.status === 'fulfilled') setInscripciones(membresias.value.inscripciones);
      if (guardadas.status === 'fulfilled') setRutinas(guardadas.value.rutinas);
      if (membresias.status === 'rejected' || guardadas.status === 'rejected') setError('No se pudo cargar todo el perfil.');
      setCargando(false);
    });
    return () => { activo = false; };
  }, [token]);

  async function actualizar(inscripcion: Inscripcion, cancelar: boolean) {
    if (ocupado || (cancelar && !window.confirm(`¿Cancelar tu suscripción a ${inscripcion.plan}?`))) return;
    setOcupado(true);
    setError('');
    setEstado('');
    try {
      if (cancelar) {
        await cancelarInscripcion(token, inscripcion.id);
        setEstado('Suscripción cancelada.');
      } else if (inscripcion.orden_pago) {
        const pago = await verificarPago(token, inscripcion.orden_pago);
        setEstado(pago.estado === 'aprobada' ? 'Pago verificado e inscripción aprobada.' : 'El pago sigue pendiente de confirmación.');
      }
      setInscripciones((await listarInscripciones(token)).inscripciones);
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo actualizar la inscripción.');
    } finally {
      setOcupado(false);
    }
  }

  return <div className="mt-6 space-y-6 text-sm">
    {cargando && <p role="status">Cargando tu perfil…</p>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {estado && <p role="status" className="text-yellow-200">{estado}</p>}
    <section aria-labelledby="perfil-inscripciones">
      <h3 id="perfil-inscripciones" className="mb-3 text-lg font-bold text-yellow-200">Mis inscripciones</h3>
      {!cargando && !inscripciones.length && !error && <p>Aún no tienes inscripciones.</p>}
      <ul className="space-y-3">{inscripciones.map(item => <li className="rounded-xl border border-white/15 p-3" key={item.id}>
        <p className="font-semibold">{item.plan} · {item.sede}</p>
        <p>L {item.precio_mensual} · {item.estado}</p>
        {item.estado === 'aprobada' && <>
          <p className="mt-2 text-gray-300">
            Vencimiento: {item.fecha_vencimiento
              ? new Date(item.fecha_vencimiento).toLocaleDateString('es-HN')
              : 'No disponible'}
          </p>

          <button type="button" disabled={ocupado}
            onClick={() => setRenovando(renovando === item.id ? null : item.id)}
            className="mt-3 min-h-11 w-full rounded-lg bg-yellow-400 px-3 font-bold text-black">
            {renovando === item.id ? 'Cerrar renovación' : 'Renovar membresía'}
          </button>

          {renovando === item.id && (
            <PagoInscripcion
              token={token}
              sede={item.sede_codigo}
              plan={item.plan_codigo}
              precio={Number(item.precio_mensual)}
            />
          )}
        </>}

        {item.orden_pago && (item.estado === 'pendiente' || item.estado === 'aprobada') && <button type="button" disabled={ocupado} onClick={() => void actualizar(item, item.estado === 'aprobada')} className="mt-2 min-h-11 rounded-lg border border-yellow-400/40 px-3 font-bold text-yellow-200 disabled:opacity-50">
          {item.estado === 'pendiente' ? 'Verificar pago' : 'Cancelar suscripción'}
        </button>}
      </li>)}</ul>
    </section>

    <section className="space-y-3">
      <h3 className="text-lg font-bold text-yellow-200">
        Historial de pagos
      </h3>

      {!cargando && !pagos.length && <p>No hay pagos disponibles para mostrar.</p>}

      {pagos.map(pago => (
        <div key={pago.id_pago}
          className="rounded-xl border border-white/15 p-4">
          <div className="flex justify-between gap-3">
            <p className="font-bold">{pago.plan}</p>
            <p className="font-bold text-yellow-400">
              L {Number(pago.monto).toFixed(2)}
            </p>
          </div>
          <p className="mt-2 text-gray-300">
            Tarjeta: •••• {pago.ultimos_digitos}
          </p>
          <p className="text-gray-400">
            {new Date(pago.fecha_pago).toLocaleDateString('es-HN')}
          </p>
          <p className="mt-1 text-green-400">
            {pago.estado}
          </p>
        </div>
      ))}
    </section>

    <section aria-labelledby="perfil-rutinas">
      <h3 id="perfil-rutinas" className="mb-3 text-lg font-bold text-yellow-200">Mis rutinas</h3>
      {!cargando && !rutinas.length && !error && <p>Aún no tienes rutinas guardadas.</p>}
      {rutinas.map(item => <details className="mb-2 rounded-xl border border-white/15 p-3" key={item.id_rutina}>
        <summary className="cursor-pointer break-words font-semibold text-yellow-100">{item.objetivo}</summary>
        <div className="mt-2 space-y-2 break-words"><ReactMarkdown
          remarkPlugins={[remarkGfm]}
          skipHtml
          components={{
            img: () => null,
            table: ({ children, ...props }) => (
              <div className="my-3 max-w-full overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs" {...props}>{children}</table>
              </div>
            ),
            th: ({ ...props }) => <th className="border border-zinc-700 bg-black/40 px-2 py-2 font-bold text-yellow-200" {...props} />,
            td: ({ ...props }) => <td className="border border-zinc-700 px-2 py-2 align-top" {...props} />,
            strong: ({ ...props }) => <strong className="font-bold text-yellow-100" {...props} />,
            p: ({ ...props }) => <p className="my-3 leading-6" {...props} />,
            ul: ({ ...props }) => <ul className="my-3 list-disc space-y-1 pl-5" {...props} />,
            ol: ({ ...props }) => <ol className="my-3 list-decimal space-y-1 pl-5" {...props} />,
          }}
        >{item.respuesta_ia}</ReactMarkdown></div>
      </details>)}
    </section>
  </div>;
}
