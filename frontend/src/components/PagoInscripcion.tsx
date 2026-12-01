import { useEffect, useState, type FormEvent } from 'react';
import { procesarPago, listarPagos } from '../services/api.ts';

export default function PagoInscripcion({ token, sede, plan, precio }: { token: string; sede: string; plan: string; precio: number }) {
  const [nombre, setNombre] = useState('');
  const [numero, setNumero] = useState('');
  const [fecha, setFecha] = useState('');
  const [cvv, setCvv] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [referencia, setReferencia] = useState('');

  const [tarjetas, setTarjetas] = useState<string[]>([]);
  const [seleccion, setSeleccion] = useState('nueva');

  useEffect(() => {
    let activo = true;
    listarPagos(token).then(resultado => {
      if (activo) {
        setTarjetas([...new Set(resultado.pagos
          .filter(p => p.estado === 'APROBADO' && /^[0-9]{4}$/.test(p.ultimos_digitos))
          .map(p => p.ultimos_digitos))]);
      }
    }).catch(() => {});
    return () => { activo = false; };
  }, [token]);

  function fechaValida(valor: string) {
    if (!/^\d{2}\/\d{2}$/.test(valor)) return false;
    const [mes, anio] = valor.split('/').map(Number);
    const ahora = new Date();
    return mes >= 1 && mes <= 12 &&
      new Date(2000 + anio, mes, 1) > ahora;
  }

  async function pagar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando || referencia) return;
    setError('');

    if (seleccion === 'nueva' && (nombre.trim().length < 3 ||
        !/^\d{16}$/.test(numero.replace(/\s/g, '')) ||
        !fechaValida(fecha) || !/^\d{3}$/.test(cvv))) {
      setError('Verifica los datos ingresados.');
      return;
    }

    setEnviando(true);

    try {
      const resultado = await procesarPago(token, {
        sede,
        plan,
        precio,
        ultimos_digitos: seleccion === 'nueva' ? numero.replace(/\D/g, '').slice(-4) : seleccion
      });
      if (resultado.estado !== 'aprobada') {
        throw new Error('No se pudo confirmar el pago.');
      }
      setReferencia(resultado.orden);
      setNumero('');
      setCvv('');
      setFecha('');
      setNombre('');
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo completar el pago.');
    } finally {
      setEnviando(false);
    }
  }

  if (referencia) {
    return (
      <div className="mt-5 space-y-3 rounded-xl border border-green-500/40 bg-green-500/10 p-6 text-center">
        <div className="text-5xl text-green-400">✓</div>
        <h5 className="text-xl font-bold text-green-400">¡Pago exitoso!</h5>
        <p className="text-white">Tu membresía ha sido activada.</p>
        <p className="text-2xl font-bold text-yellow-400">L {precio.toFixed(2)}</p>
        <p className="break-all text-xs text-gray-400">Referencia: {referencia}</p>
        <p className="text-sm text-gray-300">Consulta tu membresía en Mi perfil.</p>
      </div>
    );
  }

  return (
    <form onSubmit={pagar} autoComplete="off" className="mt-5 space-y-4 rounded-xl border border-yellow-400/25 p-5">
      <h5 className="text-xl font-bold text-yellow-400">Método de pago</h5>

      {tarjetas.length > 0 && (
        <label className="block text-sm text-gray-200">
          Selecciona tu método de pago
          <select value={seleccion}
            disabled={enviando}
            onChange={e => {
              setSeleccion(e.target.value);
              setError('');
              setNumero('');
              setNombre('');
              setFecha('');
              setCvv('');
            }}
            className="sedes-input mt-2 w-full bg-zinc-900">
            <option value="nueva">Agregar nueva tarjeta</option>
            {tarjetas.map(t => (
              <option key={t} value={t}>Tarjeta terminada en {t}</option>
            ))}
          </select>
        </label>
      )}

      {seleccion !== 'nueva' && (
        <div className="rounded-xl border border-yellow-400/40 bg-zinc-900 p-5">
          <p className="font-bold text-yellow-400">Tarjeta seleccionada</p>
          <p className="mt-3 text-lg">•••• •••• •••• {seleccion}</p>
        </div>
      )}

      {seleccion === 'nueva' && <>
      <div className="space-y-5 rounded-2xl border border-yellow-400/40 bg-gradient-to-br from-zinc-800 to-black p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="font-bold text-yellow-400">FITZONE-HN</span>
          <span className="text-xl font-bold italic text-white">VISA</span>
        </div>

        <div className="h-9 w-12 rounded-md bg-yellow-400/80" />

        <p className="text-lg tracking-widest text-white">
          {numero || '•••• •••• •••• ••••'}
        </p>

        <div className="flex justify-between gap-3 text-sm text-gray-300">
          <div className="min-w-0">
            <p className="text-xs text-gray-400">Titular</p>
            <p className="break-words">{nombre.toUpperCase() || 'NOMBRE DEL TITULAR'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400">Vencimiento</p>
            <p>{fecha || 'MM/AA'}</p>
          </div>
        </div>
      </div>

      <h6 className="font-bold text-white">Tarjeta de débito / crédito</h6>

      <p className="text-xs text-gray-400">
        Modo simulado. No ingreses datos bancarios reales.
      </p>

      <label className="block text-sm text-gray-200">
        Nombre del titular
        <input required maxLength={60}
          value={nombre}
          onChange={e => setNombre(e.target.value.replace(/[^\p{L} ]/gu, ''))}
          placeholder="Nombre del titular"
          className="sedes-input mt-1 w-full" />
      </label>

      <label className="block text-sm text-gray-200">
        Número de tarjeta
        <input required inputMode="numeric" maxLength={19}
          value={numero}
          onChange={e => setNumero(e.target.value.replace(/\D/g, '').slice(0,16).replace(/(.{4})/g, '$1 ').trim())}
          placeholder="0000 0000 0000 0000"
          className="sedes-input mt-1 w-full" />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-gray-200">
          Vencimiento
          <input required inputMode="numeric" maxLength={5}
            value={fecha}
            onChange={e => setFecha(e.target.value.replace(/\D/g, '').slice(0,4).replace(/^(\d{2})(\d)/, '$1/$2'))}
            placeholder="MM/AA"
            className="sedes-input mt-1 w-full" />
        </label>

        <label className="text-sm text-gray-200">
          Código de seguridad (CVV)
          <input required type="password" inputMode="numeric" maxLength={3}
            value={cvv}
            onChange={e => setCvv(e.target.value.replace(/\D/g, '').slice(0,3))}
            placeholder="•••"
            className="sedes-input mt-1 w-full" />
        </label>
      </div>

      </>}

      <div className="flex items-center justify-between rounded-xl bg-white/5 p-4">
        <span className="text-gray-300">Total a pagar</span>
        <span className="text-2xl font-bold text-yellow-400">
          L {precio.toFixed(2)}
        </span>
      </div>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      <button disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-yellow-400 px-4 font-bold text-black transition hover:bg-yellow-300 disabled:opacity-50">
        {enviando ? 'Procesando pago…' : 'Confirmar pago'}
      </button>
    </form>
  );
}
