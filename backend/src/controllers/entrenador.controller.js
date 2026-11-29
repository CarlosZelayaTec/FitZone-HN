const {
  generarRespuestaEntrenador,
  GeminiNoConfiguradoError,
  GeminiApiError,
} = require("../services/gemini.service");

const { firmarRutina } = require("../services/rutina.service");
const MAX_HISTORIAL = 60;
const MAX_TEXTO_HISTORIAL = 6000;
const MAX_CARACTERES_HISTORIAL = 12000;
const MAX_CONTEXTO_PAGINA = 10000;
const RESPUESTA_FUERA_DE_AMBITO = "Lo siento, no estoy configurado para responder ese tipo de consultas. Estoy aquí para ayudarte con todo lo relacionado con FITZONE-HN, tu entrenamiento y nuestros servicios. ¿En qué puedo ayudarte?";
const PRECIOS_MEMBRESIAS = [
  "Estas son las membresías mensuales de FitZone-HN:",
  "- **Plan Fit — L 599 al mes.** Acceso a la sede que elijas, con equipos, cardio y pesas.",
  "- **Plan Negro — L 799 al mes.** Acceso a todas las sedes, con equipos, cardio, pesas y el beneficio de invitar a un amigo.",
  "",
  "Compara los beneficios y elige tu sede en [Membresías](#planes).",
].join("\n");
const PREGUNTAS_PRECIOS = [
  /^(?:precios?|costos?|tarifas?|planes?|paquetes?|membresias?|mensualidades?)$/,
  /^cuanto\s+(?:cuesta|cuestan|vale|valen)(?:\s+(?:al mes|por mes|(?:el|los|un)\s+(?:plan|planes|paquete|paquetes)))?$/,
  /\b(?:precio|costo|coste|tarifa)s?\s+(?:(?:de|del|para|por|los|las|un|una)\s+)*(?:planes?|paquetes?|membresias?|suscripciones?|servicios?)$/,
  /^(?:que|cuales)\s+(?:planes?|paquetes?|membresias?)\s+(?:ofrecen|tienen|hay|existen)$/,
  /^que\s+(?:incluyen?|traen?)\s+(?:el|los|un|las)\s+(?:planes?|paquetes?|membresias?)$/,
];
const PREGUNTA_INSCRIPCION = /^como\s+(?:me\s+)?(?:suscribo|inscribo|registro|puedo (?:inscribirme|suscribirme))(?:\s+(?:en|a)\s+fitzone(?:-hn)?)?$/;
const RESPUESTA_INSCRIPCION = "Abre [Membresías](#planes), pulsa **Conocer más** en el plan que prefieras y elige tu sede. Luego inicia sesión o crea una cuenta para revisar el resumen de tu inscripción.";
const PREGUNTAS_UBICACION = [
  /^(?:ubicacion(?:es)?|sedes?|sucursales?|direcciones?)$/,
  /^donde\s+(?:quedan?|estan?|se ubican?|se encuentran?|tienen sedes)(?:\s+(?:fitzone(?:-hn)?|el gimnasio|las sedes|sus sedes))?$/,
  /^(?:que|cuales|cuantas)\s+(?:sedes|sucursales)\s+(?:hay|tienen|ofrecen)$/,
  /^cuales son (?:las|sus) (?:sedes|sucursales)$/,
];
const RESPUESTA_UBICACION = [
  "FitZone-HN tiene tres sedes:",
  "",
  "- **Choluteca**, Choluteca",
  "- **Tegucigalpa**, Francisco Morazán",
  "- **San Pedro Sula**, Cortés",
  "",
  "Consulta los horarios y servicios en [Sedes](#sedes). Para pedir una dirección exacta, escríbenos por [WhatsApp](https://wa.me/50495653890).",
].join("\n");

function normalizarConsulta(texto) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^[¿¡\s]+|[?!.\s]+$/g, "");
}

const PATRONES_CONTENIDO_VISUAL = [
  /\bimagen(?:es)?\b/,
  /\bfotos?\b/,
  /\bfotografias?\b/,
  /\bilustracion(?:es)?\b/,
  /\bvideos?\b/,
  /\bvideoclips?\b/,
  /\bdibujos?\b/,
  /\banimacion(?:es)?\b/,
  /\bgifs?\b/,
  /\binfografias?\b/,
  /\bimages?\b/,
  /\bphotos?\b/,
  /\bpictures?\b/,
  /\billustrations?\b/,
  /\banimations?\b/,
  /\bdrawings?\b/,
];

const PATRONES_GENERACION_VISUAL = [
  /\bgener\w*/,
  /\bcre\w*/,
  /\bhaz\w*/,
  /\bhace\w*/,
  /\bdibuja\w*/,
  /\bilustra\w*/,
  /\bproduce\w*/,
  /\brenderiza\w*/,
  /\bedita\w*/,
  /\bmodifica\w*/,
  /\bdisena\w*/,
  /\bprepara\w*/,
  /\barma\w*/,
  /\bquiero\b/,
  /\bquisiera\b/,
  /\bnecesito\b/,
  /\bsolicito\b/,
  /\bmuestr\w*/,
  /\bensen\w*/,
  /\bcreate\b/,
  /\bgenerate\b/,
  /\bmake\b/,
  /\bdraw\b/,
  /\billustrate\b/,
  /\bproduce\b/,
  /\brender\b/,
  /\bedit\b/,
  /\bshow\b/,
];

function solicitaGenerarContenidoVisual(message) {
  const consulta = normalizarConsulta(message);
  return tienePatron(consulta, PATRONES_CONTENIDO_VISUAL) &&
    tienePatron(consulta, PATRONES_GENERACION_VISUAL);
}

const PATRONES_FITZONE = [
  /\bfit\s*zone\b/,
  /\bgimnas\w*/,
  /\bgym\b/,
  /\bentren\w*/,
  /\bejerc\w*/,
  /\brutin\w*/,
  /\bsentadill\w*/,
  /\bflexion\w*/,
  /\bpeso muerto\b/,
  /\bdominad\w*/,
  /\bzancad\w*/,
  /\babdominal\w*/,
  /\bcardio\b/,
  /\bpesas?\b/,
  /\bfuerza\b/,
  /\bmuscul\w*/,
  /\bmovilidad\b/,
  /\bestiramiento\w*/,
  /\bcalentamiento\w*/,
  /\bseries\b/,
  /\brepeticiones\b/,
  /\bprogresion\b/,
  /\bdescanso\b/,
  /\bresistencia\b/,
  /\btonificar\b/,
  /\bperder peso\b/,
  /\bbajar de peso\b/,
  /\bganar peso\b/,
  /\bganar masa\b/,
  /\bmasa muscular\b/,
  /\bimc\b/,
  /\bindice de masa corporal\b/,
  /\bnutricion\b/,
  /\balimentacion\b/,
  /\bdieta\w*/,
  /\bhidratacion\b/,
  /\bproteina\w*/,
  /\bsuplement\w*/,
  /\bcalorias\b/,
  /\bmacros\b/,
  /\bcarbohidratos\b/,
  /\bmembresia\w*/,
  /\b(?:suscripciones?|suscrib\w*|mensualidades?|cuotas?)\b/,
  /\b(?:planes?|paquetes?)\s+(?:disponibles|ofrecen|tienen|hay|existen)\b/,
  /\bplan\s+(?:fit|negro)\b/,
  /\bsede\w*/,
  /\binscrip\w*/,
  /\bmatricul\w*/,
  /\bbeneficio\w*/,
  /\bservicio\w*/,
  /\bhorario\w*/,
  /\bcontacto\b/,
  /\bwhatsapp\b/,
  /\b(?:correo|email)\b/,
  /\btelefono\b/,
  /\bubicacion\b/,
  /\bdireccion\b/,
  /\bmaquina\w*/,
  /\bequipamiento\b/,
  /\bvestidor\w*/,
  /\bducha\w*/,
  /\binscribirme\b/,
  /\bregistrarme\b/,
];

const PATRONES_FUERA_DE_AMBITO = [
  /\bpolitic\w*/,
  /\bpresident\w*/,
  /\beleccion\w*/,
  /\bprogramar\b/,
  /\bprogramacion\b/,
  /\bcodigo\b/,
  /\bsoftware\b/,
  /\bdesarrollador\w*/,
  /\bjavascript\b/,
  /\btypescript\b/,
  /\bpython\b/,
  /\bjava\b/,
  /\bc\+\+\b/,
  /\bhtml\b/,
  /\bcss\b/,
  /\bsql\b/,
  /\bmatematic\w*/,
  /\balgebra\b/,
  /\becuacion\w*/,
  /\braiz cuadrada\b/,
  /\bhistoria\b/,
  /\bsegunda guerra mundial\b/,
  /\bimperio romano\b/,
  /\bpelicul\w*/,
  /\bseries de tv\b/,
  /\bmusica\b/,
  /\bvideojueg\w*/,
  /\bactores?\b/,
  /\bcantantes?\b/,
  /\bfutbol\b/,
  /\bnoticia\w*/,
  /\bclima\b/,
];

const SEGUIMIENTOS_CONVERSACIONALES = [
  /^(?:hola|buenas|gracias|muchas gracias|ok|okay|entendido)$/,
  /^(?:y\s+)?(?:eso|ahi|alli|despues|entonces|cual|cuales|cuanto|cuanta|cuantos|cuantas|donde|cuando|como|por que)$/,
  /^(?:y\s+)?(?:cuanto|cuanta|cuantos|cuantas)\s+(?:cuesta|cuestan|vale|valen)$/,
  /^(?:me interesa|quiero saber mas|puedes ampliar|dime mas)$/,
];

const MENSAJES_ATENCION = /^(?:hola|buenas|buenos dias|buenas tardes|buenas noches|gracias|muchas gracias)$/;

function tienePatron(texto, patrones) {
  return patrones.some((patron) => patron.test(texto));
}

function esConsultaFitZone(message, history) {
  const consulta = normalizarConsulta(message);
  if (tienePatron(consulta, PATRONES_FUERA_DE_AMBITO)) return false;
  if (tienePatron(consulta, PREGUNTAS_PRECIOS) || PREGUNTA_INSCRIPCION.test(consulta)) return true;
  if (tienePatron(consulta, PREGUNTAS_UBICACION)) return true;
  if (tienePatron(consulta, PATRONES_FITZONE)) return true;
  if (MENSAJES_ATENCION.test(consulta)) return true;

  const historialRelacionado = history.some(({ role, text }) =>
    role === "user" && tienePatron(normalizarConsulta(text), PATRONES_FITZONE),
  );
  return historialRelacionado && tienePatron(consulta, SEGUIMIENTOS_CONVERSACIONALES);
}

function objeto(valor) {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function validarSolicitud(body) {
  if (!objeto(body) || typeof body.message !== "string") {
    return { error: "Escribe una consulta para FitZone AI." };
  }

  const message = body.message.trim();
  if (!message || message.length > 500) {
    return { error: "La consulta debe tener entre 1 y 500 caracteres." };
  }

  const pageContext = body.pageContext ?? "";
  if (typeof pageContext !== "string" || pageContext.length > MAX_CONTEXTO_PAGINA) {
    return { error: "El contexto de la página no es válido." };
  }

  const history = body.history ?? [];
  if (!Array.isArray(history)) {
    return { error: "El historial de la conversación no es válido." };
  }
  if (history.length > MAX_HISTORIAL) {
    return { error: "La conversación es demasiado larga. Inicia un chat nuevo." };
  }
  if (history.length % 2 !== 0) {
    return { error: "El historial debe contener turnos completos." };
  }

  const historialNormalizado = [];
  let totalCaracteres = 0;
  for (let index = 0; index < history.length; index += 1) {
    const item = history[index];
    const rolEsperado = index % 2 === 0 ? "user" : "model";
    if (!objeto(item) || item.role !== rolEsperado ||
        typeof item.text !== "string" || !item.text.trim() ||
        item.text.length > MAX_TEXTO_HISTORIAL) {
      return { error: "El historial debe contener turnos completos y válidos." };
    }

    totalCaracteres += item.text.length;
    if (totalCaracteres > MAX_CARACTERES_HISTORIAL) {
      return { error: "El historial excede el límite de contexto permitido." };
    }

    historialNormalizado.push({
      role: item.role,
      text: item.text.trim(),
    });
  }

  const profile = body.profile ?? {};
  if (!objeto(profile)) {
    return { error: "Los datos para personalizar la recomendación no son válidos." };
  }

  const perfilNormalizado = {};
  if (profile.goal !== undefined && profile.goal !== "") {
    if (typeof profile.goal !== "string" || profile.goal.trim().length > 160) {
      return { error: "El objetivo debe tener como máximo 160 caracteres." };
    }
    perfilNormalizado.goal = profile.goal.trim();
  }

  if (profile.weightKg !== undefined && profile.weightKg !== "") {
    const weightKg = Number(profile.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
      return { error: "El peso debe estar entre 25 y 300 kg." };
    }
    perfilNormalizado.weightKg = weightKg;
  }

  if (profile.availableDays !== undefined && profile.availableDays !== "") {
    const availableDays = Number(profile.availableDays);
    if (!Number.isInteger(availableDays) || availableDays < 1 || availableDays > 7) {
      return { error: "Los días disponibles deben estar entre 1 y 7." };
    }
    perfilNormalizado.availableDays = availableDays;
  }

  return {
    data: {
      message,
      history: historialNormalizado,
      profile: perfilNormalizado,
      ...(pageContext.trim() && { pageContext: pageContext.trim() }),
    },
  };
}

function crearEntrenadorController(generarRespuesta = generarRespuestaEntrenador) {
  return async (req, res) => {
    const message = typeof req.body?.message === "string" ? req.body.message : "";
    if (solicitaGenerarContenidoVisual(message)) {
      return res.status(200).json({ reply: RESPUESTA_FUERA_DE_AMBITO });
    }

    const validacion = validarSolicitud(req.body);
    if (validacion.error) {
      return res.status(400).json({ message: validacion.error });
    }

    const consulta = normalizarConsulta(validacion.data.message);
    if (tienePatron(consulta, PATRONES_FUERA_DE_AMBITO) ||
        (!validacion.data.pageContext && !esConsultaFitZone(validacion.data.message, validacion.data.history))) {
      return res.status(200).json({ reply: RESPUESTA_FUERA_DE_AMBITO });
    }

    try {
      const respuesta = (await generarRespuesta(validacion.data)).trim();
      const { message, profile } = validacion.data;
      if (req.user && respuesta.length <= 10000 &&
          /\b(rutinas?|plan de entren\w*|programa de entren\w*)\b/.test(normalizarConsulta(message + " " + respuesta))) {
        const objetivo = (profile.goal || message).slice(0, 100);
        const firma = firmarRutina(req.user.id, objetivo, respuesta);
        return res.status(200).json({ reply: respuesta, rutina: { objetivo, firma } });
      }
      return res.status(200).json({ reply: respuesta });
    } catch (error) {
      if (error instanceof GeminiNoConfiguradoError || error instanceof GeminiApiError) {
        if (tienePatron(consulta, PREGUNTAS_PRECIOS)) {
          return res.status(200).json({ reply: PRECIOS_MEMBRESIAS });
        }
        if (PREGUNTA_INSCRIPCION.test(consulta)) {
          return res.status(200).json({ reply: RESPUESTA_INSCRIPCION });
        }
        if (tienePatron(consulta, PREGUNTAS_UBICACION)) {
          return res.status(200).json({ reply: RESPUESTA_UBICACION });
        }
        if (/\bbeneficios?\b/.test(consulta) &&
            !/\b(?:plan|planes|membresias?|paquetes?|suscripciones?)\b/.test(consulta)) {
          return res.status(200).json({
            reply: "En FitZone-HN puedes entrenar con equipos para desarrollar fuerza, resistencia y condición física. Las instalaciones ofrecen un espacio cómodo y diseñado para ayudarte a mantener la motivación. Consulta [Beneficios](#beneficios) para más detalles.",
          });
        }
      }
      if (error instanceof GeminiNoConfiguradoError) {
        return res.status(503).json({
          code: "GEMINI_NOT_CONFIGURED",
          message: "Ahora mismo no puedo responder desde este canal. Puedes contactarnos al +504 9565-3890 o escribir a czelayabaca@gmail.com.",
        });
      }

      if (error instanceof GeminiApiError) {
        const mensajes = {
          MODEL_NOT_FOUND: {
            status: 502,
            message: "No puedo atender tu consulta en este momento. Puedes volver a intentarlo más tarde o contactarnos al +504 9565-3890.",
          },
          RATE_LIMITED: {
            status: 429,
            message: "Hemos recibido muchas consultas en poco tiempo. Espera un momento y vuelve a intentarlo.",
          },
          BAD_GATEWAY: {
            status: 502,
            message: "No puedo responder en este momento. Inténtalo de nuevo más tarde o contáctanos al +504 9565-3890.",
          },
          SERVICE_UNAVAILABLE: {
            status: 503,
            message: "La atención por este canal no está disponible temporalmente. Vuelve a intentarlo más tarde o escríbenos a czelayabaca@gmail.com.",
          },
          TIMEOUT: {
            status: 504,
            message: "No pude preparar una respuesta a tiempo. Inténtalo de nuevo o contáctanos al +504 9565-3890.",
          },
          EMPTY_RESPONSE: {
            status: 502,
            message: "No pude preparar una respuesta en este momento. Inténtalo de nuevo más tarde.",
          },
        };
        const detalle = mensajes[error.code] || {
          status: 502,
          message: "No puedo responder en este momento. Inténtalo de nuevo más tarde o contáctanos al +504 9565-3890.",
        };
        const retryAfterSeconds = error.code === "RATE_LIMITED"
          ? Math.max(1, Math.ceil((error.retryAfterMs || 60000) / 1000))
          : undefined;
        console.error("Error al consultar Gemini: %s (HTTP %s)", error.code, error.status);
        if (retryAfterSeconds) res.set("Retry-After", String(retryAfterSeconds));
        return res.status(detalle.status).json({
          code: error.code,
          message: detalle.message,
          ...(retryAfterSeconds && { retryAfterSeconds }),
        });
      }

      console.error("Error al consultar Gemini: fallo no clasificado");
      return res.status(502).json({
        code: "GEMINI_PROVIDER_ERROR",
        message: "No puedo responder en este momento. Inténtalo de nuevo más tarde o escríbenos a czelayabaca@gmail.com.",
      });
    }
  };
}

module.exports = {
  crearEntrenadorController,
  validarSolicitud,
  esConsultaFitZone,
  solicitaGenerarContenidoVisual,
};
