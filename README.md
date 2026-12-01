# FitZone-HN
Sitio Web de gimnasio para la clase de Programación para Sistemas Abiertos II

## FitZone AI

El chatbot usa la API de Gemini desde el backend; la clave nunca se configura en el frontend. Para desarrollo local, copia `backend/.env.example` a `backend/.env` y agrega una clave propia de Google AI Studio en `GEMINI_API_KEY`. `GEMINI_MODEL` es opcional; por defecto se usa `gemini-3.8-flash`. No compartas ni subas el archivo `.env`.

Instala las dependencias desde `backend` con `npm install` y ejecuta la API con `npm run dev`. El chatbot consulta `POST /api/entrenador`, con un límite de 60 solicitudes por IP cada 15 minutos. El historial completo del chat permanece durante la sesión del navegador y no se guarda en PostgreSQL; Gemini recibe como contexto hasta 60 mensajes completos y 12,000 caracteres recientes. Los errores temporales 502, 503, 504 y de tiempo de espera se reintentan una sola vez; los 429 respetan el tiempo de espera indicado por el proveedor. Las respuestas son orientación general y no sustituyen consejo médico.

## Panel administrativo

Para pruebas locales, configura `ADMIN_USERNAME=admin` y `ADMIN_PASSWORD=admin` en `backend/.env` y reinicia el backend. El botón de acceso existente acepta el usuario y abre `/admin` tras verificar la sesión. Deja las variables vacías para deshabilitar este acceso por entorno.

Con las dependencias instaladas, abre dos terminales PowerShell desde la raíz del repositorio.

```powershell
Set-Location backend
npm run dev
```

```powershell
Set-Location frontend
npm run dev
```

En `http://localhost:5173` (o el puerto que indique Vite), abre **Iniciar sesión**, usa `admin` / `admin` y comprueba que la URL cambie a `/admin`. Recorre Inicio, Clientes, Membresías y Sedes. **Salir** vuelve a la portada. Abre `/admin` de nuevo para confirmar que vuelve a pedir acceso.

Si PostgreSQL está desconectado, el panel conserva el menú y muestra un aviso. Las cifras aparecen como **—** hasta que llegan datos. **Reintentar** vuelve a consultar la API.

El panel consulta el esquema PostgreSQL extendido. Las cifras cuentan clientes con una inscripción aprobada como activos y clientes con estado `vencida` como vencidos. Si hay varias inscripciones, se usa una aprobada si la hay y, en su defecto, la más reciente.

## Checkout de pruebas y perfil

La base debe tener las seis tablas del esquema PostgreSQL extendido entregado para la integración. El SQL inicial en la raíz solo crea tres tablas. En una base de pruebas, aplica `backend/migrations/001_checkout.sql` después del esquema extendido. Verifica que `sedes.codigo` contenga `choluteca`, `tegucigalpa` y `san-pedro-sula`, y que `planes.codigo` contenga `fit` y `negro`, con los precios publicados de 599 y 799 HNL. Usa los registros existentes del catálogo.

La migración conserva las tablas y añade la referencia y la URL de la orden a `inscripciones`, y la referencia a la inscripción y la transacción única del proveedor a `pagos`. El código de autorización se conserva como dato informativo. Su unicidad anterior queda reservada a los registros legados.

Para habilitar Tilopay necesitas un comercio habilitado para HNL, usuario y contraseña de API, llave de integración e identificador de comercio. Pruebas y producción comparten host. Activa el modo Prueba en el portal primero y solo entonces configura `TILOPAY_TEST_ENABLED=true` en el backend. Usa una URL bajo tu frontend, por ejemplo `https://tu-sitio/?pago=retorno`, como `FITZONE_CHECKOUT_RETURN_URL`. Usa únicamente las tarjetas de prueba publicadas por Tilopay. El formulario alojado recoge los datos de tarjeta; FitZone-HN procesa únicamente los datos de facturación y los metadatos verificados. Si la API no identifica la franquicia y el prefijo no pertenece a un rango reconocido, el historial muestra «No determinada».

Tras el retorno, inicia sesión con la misma cuenta y pulsa **Verificar pago** en **Mi perfil**. La API comprueba que el pago capturado corresponde al comercio, la orden, el valor en HNL y el ambiente de prueba antes de insertar el pago y aprobar la inscripción en una sola transacción. Si el resultado sigue pendiente, consulta la orden antes de abrir otra. Las inscripciones de este checkout tienen pago único. La cancelación en el perfil conserva el historial de pagos y rutinas. Para las inscripciones legadas, el esquema no contiene vínculo a un contrato recurrente y su cancelación debe reconciliarse con el comercio.

Las rutinas generadas mientras estás autenticado pueden guardarse desde FitZone AI y consultarse en **Mi perfil → Mis rutinas**.
