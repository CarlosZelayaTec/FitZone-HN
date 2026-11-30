import { useState, type FormEvent } from 'react';
import { procesarPago } from '../services/api.ts';

export default function PagoInscripcion({ token, sede, plan, precio }: { token: string; sede: string; plan: string; precio: number }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [exitoso, setExitoso] = useState(false);
  const [referencia, setReferencia] = useState('');

  async function pagar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando || exitoso) return;

    setEnviando(true);
    setError('');

    try {
      const resultado = await procesarPago(token, { sede, plan, precio });

      if (resultado.estado !== 'aprobada') {
        throw new Error('No se pudo confirmar el pago.');
      }

      setReferencia(resultado.orden);
      setExitoso(true);
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo completar el pago.');
    } finally {
      setEnviando(false);
    }
  }

  if (exitoso) {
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
    <form onSubmit={pagar} className="mt-5 space-y-4 rounded-xl border border-yellow-400/25 p-5">
      <h5 className="text-xl font-bold text-yellow-400">Método de pago</h5>

      <div className="space-y-5 rounded-2xl border border-yellow-400/40 bg-gradient-to-br from-zinc-800 to-black p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="font-bold text-yellow-400">FITZONE-HN</span>
          <span className="text-xl font-bold italic text-white">VISA</span>
        </div>

        <div className="h-9 w-12 rounded-md bg-yellow-400/80" />

        <p className="text-lg tracking-widest text-white">
          4242 4242 4242 4242
        </p>

        <div className="flex justify-between text-sm text-gray-300">
          <span>TARJETA DE PRUEBA</span>
          <span>12/30</span>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-white/5 p-4">
        <span className="text-gray-300">Total a pagar</span>
        <span className="text-2xl font-bold text-yellow-400">
          L {precio.toFixed(2)}
        </span>
      </div>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      <button
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-yellow-400 px-4 font-bold text-black transition hover:bg-yellow-300 disabled:opacity-50"
      >
        {enviando ? 'Procesando pago…' : 'Confirmar pago'}
      </button>
    </form>
  );
}
