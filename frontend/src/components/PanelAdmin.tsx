import { useEffect, useRef, useState } from 'react';
import { consultarResumenAdmin, ErrorApi } from '../services/api.ts';
import type { ClienteAdmin, ResumenAdmin, Sesion } from '../services/api.ts';

const secciones = [
  { id: 'inicio', nombre: 'Inicio', icono: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  { id: 'clientes', nombre: 'Clientes', icono: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-12a4 4 0 0 1 0 8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z' },
  { id: 'membresias', nombre: 'Membresías', icono: 'M3 5h18v14H3zM3 10h18M7 15h4' },
  { id: 'sedes', nombre: 'Sedes', icono: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
] as const;

const estados: Record<string, string> = {
  activa: 'Activo', vencida: 'Vencido', pendiente: 'Pendiente',
  cancelada: 'Cancelado', rechazada: 'Rechazado', sin_membresia: 'Sin membresía',
};

const numero = new Intl.NumberFormat('es-HN');
const moneda = new Intl.NumberFormat('es-HN', { style: 'currency', currency: 'HNL' });
const fecha = new Intl.DateTimeFormat('es-HN', { dateStyle: 'medium' });
const control = 'min-h-10 rounded-lg border border-zinc-700 bg-[#151515] px-3 text-sm text-white';
const encabezado = 'border-b border-zinc-700 px-3 py-3 text-left font-medium text-zinc-300';
const celda = 'border-b border-zinc-700/60 px-3 py-3';

function Icono({ path }: { path: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

function etiquetaEstado(estado: string) {
  return Object.hasOwn(estados, estado) ? estados[estado] : 'Otro estado';
}

function DetalleCliente({ cliente, onCerrar }: { cliente: ClienteAdmin; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialogo.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  return <dialog ref={dialogo} aria-labelledby="admin-cliente-titulo" onCancel={(event) => { event.preventDefault(); onCerrar(); }} className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-zinc-700 bg-[#202020] p-6 text-white backdrop:bg-black/75">
    <h2 id="admin-cliente-titulo" className="text-xl font-bold">{cliente.nombre}</h2>
    <dl className="my-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm">
      <dt className="text-zinc-300">Registro</dt><dd>{cliente.fecha_registro ? fecha.format(new Date(cliente.fecha_registro)) : '—'}</dd>
      <dt className="text-zinc-300">Membresía</dt><dd>{cliente.plan ?? '—'}</dd>
      <dt className="text-zinc-300">Sede</dt><dd>{cliente.sede ?? '—'}</dd>
      <dt className="text-zinc-300">Estado</dt><dd>{etiquetaEstado(cliente.estado)}</dd>
    </dl>
    <button type="button" autoFocus onClick={onCerrar} className="min-h-10 rounded-lg bg-yellow-400 px-4 font-semibold text-black">Cerrar</button>
  </dialog>;
}

export default function PanelAdmin({ sesion, onSalir }: { sesion: Sesion; onSalir: () => void }) {
  const [seccion, setSeccion] = useState<typeof secciones[number]['id']>('inicio');
  const [datos, setDatos] = useState<ResumenAdmin | null>(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [plan, setPlan] = useState('');
  const [detalle, setDetalle] = useState<ClienteAdmin | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    consultarResumenAdmin(sesion.token, controller.signal).then((resultado) => {
      if (!controller.signal.aborted) setDatos(resultado);
    }).catch((fallo: unknown) => {
      if (controller.signal.aborted) return;
      if (fallo instanceof ErrorApi && (fallo.status === 401 || fallo.status === 403)) onSalir();
      else setError(fallo instanceof Error ? fallo.message : 'No se pudo cargar el panel.');
    });
    return () => controller.abort();
  }, [sesion.token, intento, onSalir]);

  const clientes = datos?.clientes ?? [];
  const texto = busqueda.trim().toLocaleLowerCase('es-HN');
  const clientesVisibles = clientes.filter((cliente) =>
    cliente.nombre.toLocaleLowerCase('es-HN').includes(texto)
    && (!estado || cliente.estado === estado)
    && (!plan || cliente.plan === plan));
  const estadisticas = [
    { nombre: 'Clientes', total: clientes.length },
    { nombre: 'Activos', total: clientes.filter((cliente) => cliente.estado === 'activa').length },
    { nombre: 'Vencidos', total: clientes.filter((cliente) => cliente.estado === 'vencida').length },
  ];
  const titulo = seccion === 'inicio' ? 'Panel administrativo' : secciones.find((item) => item.id === seccion)?.nombre;

  return <div className="min-h-dvh bg-[#111] px-3 py-4 text-zinc-100 sm:px-6 sm:py-8 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-yellow-400">
    <div className="mx-auto max-w-6xl rounded-2xl border border-[#383838] p-3 sm:p-5">
      <header className="flex items-center justify-between border-b border-[#383838] pb-4">
        <span className="font-bold tracking-wide text-yellow-400">FITZONE-HN</span>
        <div aria-label="Perfil del administrador" className="flex flex-col items-center gap-1 text-sm">
          <span className="text-yellow-400"><Icono path="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 19a7 7 0 0 1 14 0" /></span>
          {sesion.usuario.nombre}
        </div>
      </header>
      <div className="grid gap-5 pt-5 md:grid-cols-[175px_minmax(0,1fr)] lg:grid-cols-[200px_minmax(0,1fr)]">
        <aside>
          <p className="mb-3 text-xs font-medium text-zinc-300 uppercase">Administración</p>
          <nav aria-label="Administración" className="grid grid-cols-2 gap-1 sm:grid-cols-4 md:grid-cols-1">
            {secciones.map(({ id, nombre, icono }) => <button key={id} type="button" aria-current={seccion === id ? 'page' : undefined} onClick={() => setSeccion(id)} className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm ${seccion === id ? 'bg-yellow-400 font-semibold text-black' : 'hover:bg-[#252525]'}`}>
              <Icono path={icono} />{nombre}
            </button>)}
          </nav>
          <div className="mt-2 border-t border-[#383838] pt-2 md:mt-5 md:pt-3">
            <button type="button" onClick={onSalir} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-[#252525]">
              <Icono path="M10 3H4v18h6m4-14 5 5-5 5m5-5H8" />Salir
            </button>
          </div>
        </aside>
        <main className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">{titulo}</h1>
          {seccion === 'inicio' && <p className="mt-1 text-sm text-zinc-300">Resumen general de FitZone-HN</p>}
          {error && <div role="alert" className="mt-4 rounded-lg border border-red-400/40 p-4 text-sm">
            <p>{error}</p>
            <button type="button" className="mt-2 min-h-10 text-yellow-400 underline" onClick={() => { setError(''); setIntento(intento + 1); }}>Reintentar</button>
          </div>}
          {!datos && !error && <p role="status" className="mt-4 text-sm text-zinc-300">Cargando datos…</p>}
          {seccion === 'inicio' && <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            {estadisticas.map(({ nombre, total }) => <div key={nombre} className="rounded-xl bg-[#202020] px-3 py-3 sm:p-4">
              <dt className="text-xs text-zinc-300 sm:text-sm">{nombre}</dt>
              <dd className="mt-1 text-lg font-bold text-yellow-400 sm:text-2xl">{datos ? numero.format(total) : <span aria-label="Dato no disponible">—</span>}</dd>
            </div>)}
          </dl>}
          {(seccion === 'inicio' || seccion === 'clientes') && <section aria-labelledby="admin-clientes" className="mt-4 rounded-xl bg-[#202020] p-3 sm:p-4">
            <h2 id="admin-clientes" className="font-semibold">Clientes registrados</h2>
            <fieldset disabled={!datos} className="my-3 grid gap-2 disabled:opacity-60 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <legend className="sr-only">Búsqueda y filtros de clientes</legend>
              <label className="relative flex items-center">
                <span className="sr-only">Buscar por nombre</span>
                <span className="pointer-events-none absolute left-3 text-zinc-300"><Icono path="m21 21-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" /></span>
                <input type="search" value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar por nombre" className={`${control} w-full pl-9`} />
              </label>
              <select aria-label="Filtrar por estado" value={estado} onChange={(event) => setEstado(event.target.value)} className={control}>
                <option value="">Todos los estados</option>
                {Object.entries(estados).map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
              </select>
              <select aria-label="Filtrar por plan" value={plan} onChange={(event) => setPlan(event.target.value)} className={control}>
                <option value="">Todos los planes</option>
                {Array.from(new Set(datos?.membresias.map((item) => item.nombre))).map((nombre) => <option key={nombre}>{nombre}</option>)}
              </select>
            </fieldset>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{['Cliente', 'Plan', 'Estado', 'Datos'].map((columna) => <th scope="col" key={columna} className={encabezado}>{columna}</th>)}</tr></thead>
                <tbody>{clientesVisibles.map((cliente) => <tr key={cliente.id}>
                  <th scope="row" className={`${celda} text-left font-medium`}>{cliente.nombre}</th>
                  <td className={celda}>{cliente.plan ?? '—'}</td>
                  <td className={`${celda} ${cliente.estado === 'activa' ? 'text-green-400' : cliente.estado === 'vencida' ? 'text-red-400' : 'text-zinc-300'}`}>{etiquetaEstado(cliente.estado)}</td>
                  <td className={celda}><button type="button" aria-label={`Ver datos de ${cliente.nombre}`} onClick={() => setDetalle(cliente)} className="min-h-9 rounded px-2 text-yellow-400 hover:bg-yellow-400/10">Ver</button></td>
                </tr>)}</tbody>
              </table>
            </div>
            {error && <p className="p-3 text-sm text-zinc-300">El listado de clientes no está disponible.</p>}
            {datos && !clientesVisibles.length && <p role="status" className="p-3 text-sm text-zinc-300">{clientes.length ? 'No hay clientes que coincidan con los filtros.' : 'Aún no hay clientes registrados.'}</p>}
          </section>}
          {datos && seccion === 'membresias' && <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {datos.membresias.map((item) => <li key={item.id} className="rounded-xl bg-[#202020] p-4">
              <h2 className="font-semibold">{item.nombre}</h2><p className="mt-1 text-yellow-400">{moneda.format(Number(item.precio))}</p>
            </li>)}
            {!datos.membresias.length && <li className="text-sm text-zinc-300">No hay membresías registradas.</li>}
          </ul>}
          {datos && seccion === 'sedes' && <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {datos.sedes.map((item) => <li key={item.id} className="rounded-xl bg-[#202020] p-4">
              <h2 className="font-semibold">{item.nombre}</h2><p className="mt-1 text-sm text-zinc-300">{item.ubicacion}</p>
            </li>)}
            {!datos.sedes.length && <li className="text-sm text-zinc-300">No hay sedes registradas.</li>}
          </ul>}
        </main>
      </div>
    </div>
    {detalle && <DetalleCliente cliente={detalle} onCerrar={() => setDetalle(null)} />}
  </div>;
}
