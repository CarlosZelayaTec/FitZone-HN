import { useState } from 'react';
import type { Usuario } from '../services/api';
import { membresias, sedes } from './sedesData';

type Props = { token: string; usuario: Usuario; sede: (typeof sedes)[number]; plan: (typeof membresias)[number]; onCambiarPlan: () => void; onCambiarCuenta: () => void };

export default function ConfirmacionInscripcion({ token, usuario, sede, plan, onCambiarPlan, onCambiarCuenta }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState('');
  const [confirmada, setConfirmada] = useState(false);

  async function confirmar() {
    if (enviando || confirmada) return;
    setEnviando(true);
    setResultado('');
    try {
      const respuesta = await fetch('/api/inscripciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sedeId: sede.id, planId: plan.id }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(datos.message || 'No se pudo registrar la solicitud');
      }
      if (!datos.inscripcion?.id) {
        throw new Error('El servidor no confirmó el registro');
      }
      setConfirmada(true);
      setResultado(`Solicitud #${datos.inscripcion.id} registrada correctamente. Estado: pendiente.`);
    } catch (error) {
      setResultado(error instanceof Error ? error.message : 'Error de conexión');
    } finally {
      setEnviando(false);
    }
  }

  return <div className="grid gap-6 md:grid-cols-[0.8fr_1.2fr]">
    <div><img src={sede.imagen} srcSet={sede.imagenSrcSet} sizes="(min-width: 1280px) 560px, (min-width: 768px) 50vw, 100vw" alt={sede.alt} width="1536" height="1024" className="h-auto w-full rounded-2xl border border-yellow-400/20 object-contain" /><p className="mt-3 text-sm leading-6 text-gray-400">Horarios, instalaciones y servicios propuestos para el proyecto universitario. {sede.direccion}.</p></div>
    <div className="rounded-2xl border border-yellow-400/25 bg-zinc-950 p-5 sm:p-6">
      <p className="text-sm font-bold tracking-wider text-yellow-300">PASO 4 · REVISA TU SOLICITUD</p>
      <h4 className="mt-2 text-xl font-black text-white">Todo tu entrenamiento, en un resumen</h4>
      <dl className="mt-5 space-y-4 text-base">
        <div><dt className="text-sm text-gray-400">Titular de la cuenta</dt><dd className="mt-1 break-words font-semibold text-white">{usuario.nombre}</dd><dd className="mt-1 break-all text-sm text-gray-300">{usuario.email}</dd></div>
        <div className="border-t border-white/10 pt-4"><dt className="text-sm text-gray-400">Sede principal seleccionada</dt><dd className="mt-1 font-semibold text-white">{sede.nombre}</dd><dd className="mt-1 text-sm text-gray-300">{sede.ciudad}, {sede.departamento}</dd></div>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-white/10 pt-4"><div><dt className="text-sm text-gray-400">Membresía</dt><dd className="mt-1 font-black text-yellow-300">{plan.nombre}</dd></div><div><dt className="text-sm text-gray-400">Precio mensual</dt><dd className="mt-1 text-3xl font-black text-white">L {plan.precio}<span className="text-sm font-normal text-gray-400"> / mes</span></dd></div></div>
      </dl>
      <p className="mt-5 font-bold text-yellow-200">{plan.nombre} · L {plan.precio}/mes</p>
      <h5 className="mt-4 font-semibold text-white">Beneficios propuestos</h5>
      <ul className="mt-3 space-y-2 text-sm leading-6 text-gray-300">{plan.beneficios.map((beneficio) => <li key={beneficio}><span aria-hidden="true" className="mr-2 text-yellow-400">✓</span>{beneficio}</li>)}</ul>
      <p className="mt-4 rounded-xl border border-yellow-400/20 p-3 text-sm leading-6 text-yellow-100"><strong>Alcance del acceso:</strong> {plan.alcance}{plan.id === 'fit' ? `: ${sede.nombre}.` : `. Tu sede principal es ${sede.nombre}.`} Regla comercial propuesta; su aplicación depende de la integración con el backend.</p>
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={onCambiarPlan} className="min-h-11 rounded-xl border border-zinc-600 px-3 text-sm font-bold text-gray-200 hover:border-yellow-400 focus-visible:outline-2 focus-visible:outline-yellow-300">CAMBIAR PLAN</button><button type="button" onClick={onCambiarCuenta} className="min-h-11 rounded-xl border border-zinc-600 px-3 text-sm font-bold text-gray-200 hover:border-yellow-400 focus-visible:outline-2 focus-visible:outline-yellow-300">CAMBIAR CUENTA</button></div>
      {resultado && (
        <p role="status" aria-live="polite"
           className="mt-5 rounded-xl border border-yellow-400/30 p-4 text-yellow-100">
          {resultado}
        </p>
      )}
      <button
        type="button"
        onClick={confirmar}
        disabled={enviando || confirmada}
        className="mt-4 min-h-12 w-full rounded-xl bg-yellow-400 px-4 py-3 font-black text-black disabled:opacity-50"
      >
        {confirmada ? 'SOLICITUD REGISTRADA' :
         enviando ? 'GUARDANDO SOLICITUD...' :
         'CONFIRMAR SOLICITUD'}
      </button>
      <p className="mt-3 text-sm leading-6 text-gray-400">Precios y beneficios propuestos para el proyecto universitario, sujetos a confirmación. No se realiza ningún pago. Al recargar se conservan tu sede y tu plan, pero tendrás que iniciar sesión nuevamente.</p>
    </div>
  </div>;
}
