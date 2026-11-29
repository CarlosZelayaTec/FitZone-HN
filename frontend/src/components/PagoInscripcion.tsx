import { useState, type FormEvent } from 'react';
import { iniciarCheckout } from '../services/api.ts';

const campos = [
  ['FirstName', 'Nombre', 'given-name'], ['LastName', 'Apellidos', 'family-name'],
  ['Address', 'Dirección', 'street-address'], ['City', 'Ciudad', 'address-level2'],
  ['State', 'Departamento (código ISO, ej. HN-FM)', 'address-level1'],
  ['ZipPostCode', 'Código postal', 'postal-code'], ['Telephone', 'Teléfono', 'tel'],
] as const;

export default function PagoInscripcion({ token, sede, plan, precio }: { token: string; sede: string; plan: string; precio: number }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  async function pagar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    const facturacion = Object.fromEntries(new FormData(event.currentTarget));
    setEnviando(true);
    setError('');
    try {
      const { url } = await iniciarCheckout(token, { sede, plan, precio, facturacion });
      const destino = new URL(url);
      if (destino.origin !== 'https://secure.tilopay.com') throw new Error('El enlace de pago no es válido.');
      window.location.assign(destino.href);
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo abrir el checkout.');
      setEnviando(false);
    }
  }
  return <form onSubmit={pagar} className="mt-5 space-y-4 rounded-xl border border-yellow-400/25 p-4">
    <h5 className="font-bold text-yellow-200">Pago de prueba</h5>
    <p className="text-sm text-gray-300">Completa la facturación. Tilopay solicitará los datos de tarjeta en su formulario seguro. Usa una tarjeta de prueba. El pago es único.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {campos.map(([name, label, autoComplete]) => <label key={name} className="text-sm text-gray-200">
        {label}
        <input name={name} required maxLength={100} autoComplete={autoComplete} inputMode={name === 'Telephone' ? 'tel' : name === 'ZipPostCode' ? 'numeric' : undefined} className="sedes-input mt-1 w-full" />
      </label>)}
    </div>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    <button disabled={enviando} className="min-h-12 w-full rounded-xl bg-yellow-400 px-4 font-bold text-black disabled:opacity-50">
      {enviando ? 'Abriendo Tilopay…' : `Ir al pago de prueba · L ${precio}`}
    </button>
    <p className="text-xs text-gray-400">Al regresar, inicia sesión con la misma cuenta y verifica el pago en Mi perfil.</p>
  </form>;
}
