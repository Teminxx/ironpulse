// Sesión guiada de entrenamiento, borrador automático, temporizador de descanso
// e historial editable. Usa exclusivamente datos guardados en el dispositivo.
import { cargarDatos, guardarDatos } from "./almacen.js";
import { esFechaISOValida, formatearFecha, hoyLocal } from "./fechas.js";
import {
    GRUPOS,
    normalizarNombre,
    obtenerEjercicio,
    obtenerTodosLosEjercicios
} from "./ejercicios.js";
import { calcularMapaRecords, comprobarSubidasRango, obtenerMejorSerie } from "./rangos.js";
import { calcularRecordsPersonales, resumirEntreno } from "./estadisticas.js";
import { calcularRecomendacionEjercicio } from "./progresion.js";
import { calcularRachas } from "./rachas.js";
import { calcularResumenXP } from "./xp.js";
import {
    confirmarAccion,
    convertirNumeroDecimal,
    crearBotonIcono,
    crearIconoSvg,
    formatearNumero,
    mostrarAviso
} from "./ui.js";

const ICONOS = Object.freeze({
    borrar: "M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5",
    copiar: "M8 8h11v11H8zM5 16H4V4h12v1",
    quitar: "m6 6 12 12M18 6 6 18",
    check: "m5 12 4 4L19 6",
    subir: "M12 19V5M6 11l6-6 6 6",
    bajar: "M12 5v14M6 13l6 6 6-6"
});

const CLAVE_TEMPORIZADOR = "ironpulse.temporizador";
const MAXIMO_SERIES_EJERCICIO = 40;
const OBJETIVO_POR_DEFECTO = Object.freeze({ repsMin: 8, repsMax: 12 });

const ETIQUETAS_ESTADO_RECO = Object.freeze({
    "sin-datos": "Sin datos",
    insuficiente: "Consolida",
    estable: "Rendimiento estable",
    inestable: "Rendimiento inestable",
    deload: "Descarga"
});

const ETIQUETAS_ACCION_RECO = Object.freeze({
    iniciar: "Peso inicial",
    mantener: "Mantener",
    aumentar: "Subir carga",
    orientar: "Carga orientativa",
    "reducir-asistencia": "Menos asistencia",
    deload: "Descarga"
});

let estado = crearEstadoVacio();
let navegar = () => {};
let entrenosInicializados = false;
let filtroGrupo = "Todos";
let busquedaSelector = "";
let errorAutoguardadoMostrado = false;
let temporizador = null;
let intervaloReloj = null;

function crearEstadoVacio() {
    return {
        fecha: hoyLocal(),
        ejercicios: [],
        entrenoId: null,
        rutinaId: null,
        diaId: null,
        nombreDia: null,
        inicioEn: Date.now()
    };
}

function crearSerieVacia() {
    return { peso: "", reps: "", completada: false, rpe: "", rir: "", tipo: "efectiva" };
}

function normalizarEjercicioBorrador(ejercicio) {
    return {
        ejercicioId: ejercicio.ejercicioId,
        series: Array.isArray(ejercicio.series) && ejercicio.series.length > 0
            ? ejercicio.series.map((serie) => ({
                peso: String(serie?.peso ?? ""),
                reps: String(serie?.reps ?? ""),
                completada: Boolean(serie?.completada),
                rpe: String(serie?.rpe ?? ""),
                rir: String(serie?.rir ?? ""),
                tipo: serie?.tipo === "calentamiento" ? "calentamiento" : "efectiva"
            }))
            : [crearSerieVacia()],
        descansoSeg: Number.isInteger(Number(ejercicio.descansoSeg)) ? Number(ejercicio.descansoSeg) : 90,
        nota: typeof ejercicio.nota === "string" ? ejercicio.nota : "",
        superserie: typeof ejercicio.superserie === "string" ? ejercicio.superserie : null
    };
}

export function inicializarEntrenos({ irAPestana = () => {} } = {}) {
    if (entrenosInicializados) {
        return;
    }

    const fechaInput = document.getElementById("fecha-entrenamiento");
    const listaEntrenamiento = document.getElementById("lista-entrenamiento");
    const listaHistorial = document.getElementById("lista-historial");
    const botonAgregar = document.getElementById("btn-agregar-ejercicio");
    const botonGuardar = document.getElementById("btn-guardar-entrenamiento");
    const dialogoEjercicio = document.getElementById("dialogo-ejercicio");

    if (!fechaInput || !listaEntrenamiento || !listaHistorial || !botonAgregar || !botonGuardar || !dialogoEjercicio) {
        return;
    }

    navegar = irAPestana;
    const borradorRecuperado = recuperarBorrador();

    fechaInput.addEventListener("change", manejarCambioFecha);
    botonAgregar.addEventListener("click", abrirSelectorEjercicio);
    botonGuardar.addEventListener("click", guardarEntrenamiento);
    listaEntrenamiento.addEventListener("click", manejarClickEntrenamiento);
    listaEntrenamiento.addEventListener("input", manejarEntradaSerie);
    listaEntrenamiento.addEventListener("change", manejarCambioSerie);
    listaHistorial.addEventListener("click", manejarClickHistorial);

    document.getElementById("btn-cancelar-edicion")?.addEventListener("click", () => {
        descartarTrabajoActual(
            "Cancelar edición",
            "Se perderán los cambios no guardados de este entrenamiento.",
            "Cancelar edición"
        );
    });

    document.getElementById("btn-descartar-borrador")?.addEventListener("click", () => {
        descartarTrabajoActual(
            "Descartar borrador",
            "Se borrará el borrador guardado en este dispositivo.",
            "Descartar borrador"
        );
    });

    document.getElementById("btn-cerrar-selector")?.addEventListener("click", () => {
        dialogoEjercicio.close();
    });

    document.getElementById("btn-cerrar-resumen")?.addEventListener("click", () => {
        document.getElementById("dialogo-resumen")?.close();
    });

    // Temporizador de descanso.
    document.getElementById("btn-descanso-pausar")?.addEventListener("click", alternarPausaDescanso);
    document.getElementById("btn-descanso-reiniciar")?.addEventListener("click", reiniciarDescanso);
    document.getElementById("btn-descanso-terminar")?.addEventListener("click", () => terminarDescanso({ aviso: false }));
    document.getElementById("btn-descanso-mas")?.addEventListener("click", anadirQuinceSegundos);

    const buscador = document.getElementById("buscador-ejercicio");
    buscador?.addEventListener("input", manejarBusquedaSelector);
    buscador?.addEventListener("keydown", (evento) => {
        if (evento.key === "Enter") {
            evento.preventDefault();
        }
    });

    document.getElementById("filtros-grupo")?.addEventListener("click", manejarFiltroGrupo);
    document.getElementById("lista-selector-ejercicios")?.addEventListener("click", manejarSeleccionEjercicio);

    entrenosInicializados = true;
    restaurarTemporizador();
    renderizarEntrenar();
    renderizarHistorial();

    // Mantiene visible el tiempo transcurrido aunque no haya descanso activo.
    if (intervaloReloj === null) {
        intervaloReloj = window.setInterval(actualizarTiempoSesion, 30000);
    }

    if (borradorRecuperado) {
        mostrarAviso("Borrador recuperado. Puedes continuar donde lo dejaste.", "info", 5000);
    }
}

// ---------------------------------------------------------------------------
// Render de la sesión guiada
// ---------------------------------------------------------------------------

export function renderizarEntrenar() {
    const lista = document.getElementById("lista-entrenamiento");
    const estadoVacio = document.getElementById("estado-vacio-entreno");
    const fechaInput = document.getElementById("fecha-entrenamiento");

    if (!lista || !estadoVacio || !fechaInput) {
        return;
    }

    const datos = cargarDatos();
    fechaInput.value = estado.fecha;
    lista.replaceChildren();

    estado.ejercicios.forEach((ejercicioEstado, indice) => {
        const ejercicio = obtenerEjercicio(ejercicioEstado.ejercicioId, datos.ejerciciosPropios);
        lista.appendChild(crearTarjetaEjercicio(ejercicioEstado, indice, ejercicio, datos));
    });

    estadoVacio.hidden = estado.ejercicios.length > 0;
    actualizarCabeceraEntrenamiento();
    actualizarInfoSesion();
}

function actualizarCabeceraEntrenamiento() {
    const indicador = document.getElementById("indicador-borrador");
    const avisoEdicion = document.getElementById("aviso-edicion");
    const textoEdicion = document.getElementById("texto-edicion");
    const botonDescartar = document.getElementById("btn-descartar-borrador");
    const botonGuardar = document.getElementById("btn-guardar-entrenamiento");
    const hayTrabajo = estado.ejercicios.length > 0 || Boolean(estado.entrenoId);

    if (indicador) {
        indicador.hidden = !hayTrabajo;
        indicador.textContent = estado.entrenoId ? "Editando" : "Borrador guardado";
    }

    if (avisoEdicion) {
        avisoEdicion.hidden = !estado.entrenoId;
    }

    if (textoEdicion && estado.entrenoId) {
        textoEdicion.textContent = `Editando el entrenamiento del ${formatearFecha(estado.fecha)}. Al guardar se sustituirá la versión original.`;
    }

    if (botonDescartar) {
        botonDescartar.hidden = !hayTrabajo;
    }

    if (botonGuardar) {
        botonGuardar.textContent = estado.entrenoId ? "Guardar cambios" : "Guardar entrenamiento";
    }
}

function formatearDuracionTranscurrida(ms) {
    const totalMin = Math.max(0, Math.floor(ms / 60000));
    if (totalMin < 60) {
        return `${totalMin} min`;
    }
    const horas = Math.floor(totalMin / 60);
    const minutos = totalMin % 60;
    return `${horas} h ${String(minutos).padStart(2, "0")} min`;
}

function actualizarInfoSesion() {
    const contenedor = document.getElementById("info-sesion");
    if (!contenedor) {
        return;
    }

    const hayInfo = Boolean(estado.nombreDia || estado.rutinaId || estado.inicioEn);
    contenedor.hidden = !hayInfo || (estado.ejercicios.length === 0 && !estado.rutinaId);

    if (contenedor.hidden) {
        contenedor.replaceChildren();
        return;
    }

    contenedor.replaceChildren();

    const titulo = document.createElement("strong");
    titulo.className = "info-sesion-titulo";
    titulo.textContent = estado.nombreDia ? `Rutina · ${estado.nombreDia}` : "Sesión libre";

    const detalle = document.createElement("span");
    detalle.id = "tiempo-sesion";
    detalle.className = "info-sesion-tiempo";
    detalle.textContent = textoDuracionSesion();

    contenedor.append(titulo, detalle);
}

function textoDuracionSesion() {
    if (estado.entrenoId || !estado.inicioEn) {
        return "Editando sesión guardada";
    }
    return `Duración: ${formatearDuracionTranscurrida(Date.now() - estado.inicioEn)}`;
}

function actualizarTiempoSesion() {
    const elemento = document.getElementById("tiempo-sesion");
    if (elemento) {
        elemento.textContent = textoDuracionSesion();
    }
}

function obtenerObjetivoRutina(datos, ejercicioEstado, totalSeries) {
    const rutina = (datos.rutinas ?? []).find((item) => item.id === estado.rutinaId);
    const dia = rutina?.dias?.find((item) => item.id === estado.diaId);
    const item = dia?.ejercicios?.find((ejercicio) => ejercicio.ejercicioId === ejercicioEstado.ejercicioId);

    return {
        series: totalSeries,
        repsMin: item?.repsMin ?? OBJETIVO_POR_DEFECTO.repsMin,
        repsMax: item?.repsMax ?? OBJETIVO_POR_DEFECTO.repsMax,
        pesoInicial: item?.pesoInicial ?? null,
        incremento: item?.incremento ?? null
    };
}

function calcularRecomendacionPara(ejercicioEstado, ejercicio, datos) {
    return calcularRecomendacionEjercicio({
        ejercicioId: ejercicioEstado.ejercicioId,
        ejercicio,
        entrenos: datos.entrenos,
        config: datos.ajustes?.progresion ?? {},
        objetivo: obtenerObjetivoRutina(datos, ejercicioEstado, ejercicioEstado.series.length),
        excluirEntrenoId: estado.entrenoId,
        fecha: estado.fecha
    });
}

function crearTarjetaEjercicio(ejercicioEstado, indice, ejercicio, datos) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-ejercicio";
    tarjeta.dataset.indice = String(indice);

    const nombre = ejercicio?.nombre ?? "Ejercicio eliminado";
    const grupo = ejercicio?.grupo ?? "Sin grupo";
    const rankeable = Boolean(ejercicio?.rankeable);
    const ultimaVez = obtenerUltimaVez(
        ejercicioEstado.ejercicioId,
        datos.entrenos,
        estado.entrenoId,
        datos.ejerciciosPropios
    );

    const cabecera = document.createElement("header");
    cabecera.className = "cabecera-ejercicio";

    const bloqueTitulo = document.createElement("div");
    const titulo = document.createElement("h2");
    titulo.textContent = nombre;

    const meta = document.createElement("div");
    meta.className = "meta-ejercicio";

    const etiquetaGrupo = document.createElement("span");
    etiquetaGrupo.className = "etiqueta-grupo";
    etiquetaGrupo.textContent = grupo;
    meta.appendChild(etiquetaGrupo);

    if (rankeable) {
        const etiquetaRanking = document.createElement("span");
        etiquetaRanking.className = "etiqueta-ranking";
        etiquetaRanking.textContent = "Puntúa";
        meta.appendChild(etiquetaRanking);
    }

    if (ejercicio?.asistido) {
        const etiquetaAsistido = document.createElement("span");
        etiquetaAsistido.className = "etiqueta-asistido";
        etiquetaAsistido.textContent = "Asistido";
        meta.appendChild(etiquetaAsistido);
    }

    if (ejercicioEstado.superserie) {
        const etiquetaSuper = document.createElement("span");
        etiquetaSuper.className = "etiqueta-superserie";
        etiquetaSuper.textContent = `Superserie ${ejercicioEstado.superserie}`;
        meta.appendChild(etiquetaSuper);
    }

    bloqueTitulo.append(titulo, meta);

    const accionesCabecera = document.createElement("div");
    accionesCabecera.className = "acciones-cabecera-ejercicio";

    const botonFicha = document.createElement("button");
    botonFicha.type = "button";
    botonFicha.className = "boton boton-texto boton-pequeno";
    botonFicha.dataset.accion = "ver-ficha";
    botonFicha.dataset.indice = String(indice);
    botonFicha.textContent = "Ficha";

    const botonQuitar = crearBotonIcono({
        etiqueta: `Quitar ${nombre} del entrenamiento`,
        ruta: ICONOS.quitar,
        peligro: true
    });
    botonQuitar.dataset.accion = "quitar-ejercicio";
    botonQuitar.dataset.indice = String(indice);

    accionesCabecera.append(botonFicha, botonQuitar);
    cabecera.append(bloqueTitulo, accionesCabecera);
    tarjeta.appendChild(cabecera);

    // Última sesión registrada.
    const ultima = document.createElement("p");
    ultima.className = "ultima-vez";

    if (ultimaVez) {
        const etiqueta = document.createElement("strong");
        etiqueta.textContent = "Última vez: ";
        ultima.append(
            etiqueta,
            document.createTextNode(
                `${formatearFecha(ultimaVez.fecha)} · ${formatearSeries(ultimaVez.series)}`
            )
        );
    } else {
        ultima.textContent = "Sin registros anteriores para este ejercicio.";
    }

    tarjeta.appendChild(ultima);

    // Recomendación de carga (solo si el ejercicio existe).
    if (ejercicio) {
        tarjeta.appendChild(crearBloqueRecomendacion(calcularRecomendacionPara(ejercicioEstado, ejercicio, datos), indice));
    }

    const listaSeries = document.createElement("div");
    listaSeries.className = "series-lista";

    ejercicioEstado.series.forEach((serie, indiceSerie) => {
        listaSeries.appendChild(crearFilaSerie(
            serie,
            indice,
            indiceSerie,
            nombre,
            ejercicioEstado.series.length
        ));
    });

    tarjeta.appendChild(listaSeries);

    const botonAgregarSerie = document.createElement("button");
    botonAgregarSerie.type = "button";
    botonAgregarSerie.className = "boton-agregar-serie";
    botonAgregarSerie.dataset.accion = "agregar-serie";
    botonAgregarSerie.dataset.indice = String(indice);
    botonAgregarSerie.textContent = "+ Añadir serie";
    tarjeta.appendChild(botonAgregarSerie);

    tarjeta.appendChild(crearOpcionesEjercicio(ejercicioEstado, indice, nombre));

    return tarjeta;
}

function crearBloqueRecomendacion(recomendacion, indice) {
    const bloque = document.createElement("section");
    bloque.className = `recomendacion-ejercicio reco-${recomendacion.estado}`;
    bloque.setAttribute("aria-label", "Recomendación de carga");

    const fila = document.createElement("div");
    fila.className = "recomendacion-cabecera";

    const etiqueta = document.createElement("span");
    etiqueta.className = "recomendacion-estado";
    etiqueta.textContent = ETIQUETAS_ESTADO_RECO[recomendacion.estado] ?? recomendacion.estado;

    const accion = document.createElement("span");
    accion.className = "recomendacion-accion";
    accion.textContent = ETIQUETAS_ACCION_RECO[recomendacion.accion] ?? recomendacion.accion;

    fila.append(etiqueta, accion);

    const motivo = document.createElement("p");
    motivo.className = "recomendacion-motivo";
    motivo.textContent = recomendacion.motivo;

    bloque.append(fila, motivo);

    const conPeso = recomendacion.series.some((serie) => serie.pesoRecomendado !== null);
    if (conPeso) {
        const cargas = document.createElement("p");
        cargas.className = "recomendacion-cargas";
        cargas.textContent = `Propuesta: ${recomendacion.series
            .map((serie, posicion) => {
                const peso = serie.pesoRecomendado === null
                    ? "—"
                    : `${formatearNumero(serie.pesoRecomendado, 2)}×${serie.repsObjetivo}`;
                return `S${posicion + 1} ${peso}`;
            })
            .join(" · ")}`;

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-secundario boton-pequeno boton-aplicar-reco";
        boton.dataset.accion = "aplicar-recomendacion";
        boton.dataset.indice = String(indice);
        boton.textContent = "Aplicar propuesta";

        bloque.append(cargas, boton);
    }

    const ayuda = document.createElement("p");
    ayuda.className = "recomendacion-ayuda";
    ayuda.textContent = "Puedes sobrescribir el peso o las repeticiones manualmente en cada serie.";
    bloque.appendChild(ayuda);

    return bloque;
}

function crearOpcionesEjercicio(ejercicioEstado, indice, nombre) {
    const detalles = document.createElement("details");
    detalles.className = "opciones-ejercicio";

    const resumen = document.createElement("summary");
    resumen.textContent = `Descanso y notas (${ejercicioEstado.descansoSeg} s)`;

    const cuerpo = document.createElement("div");
    cuerpo.className = "opciones-ejercicio-cuerpo";

    const campoDescanso = document.createElement("label");
    campoDescanso.className = "campo-serie";
    const textoDescanso = document.createElement("span");
    textoDescanso.textContent = "Descanso (s)";
    const inputDescanso = document.createElement("input");
    inputDescanso.type = "text";
    inputDescanso.inputMode = "numeric";
    inputDescanso.autocomplete = "off";
    inputDescanso.value = String(ejercicioEstado.descansoSeg);
    inputDescanso.dataset.campo = "descansoSeg";
    inputDescanso.dataset.indiceEjercicio = String(indice);
    inputDescanso.setAttribute("aria-label", `Descanso en segundos entre series de ${nombre}`);
    campoDescanso.append(textoDescanso, inputDescanso);

    const campoNota = document.createElement("label");
    campoNota.className = "campo-serie campo-serie-ancho";
    const textoNota = document.createElement("span");
    textoNota.textContent = "Nota";
    const inputNota = document.createElement("input");
    inputNota.type = "text";
    inputNota.autocomplete = "off";
    inputNota.maxLength = 240;
    inputNota.value = ejercicioEstado.nota ?? "";
    inputNota.placeholder = "Ejemplo: banca con pausa";
    inputNota.dataset.campo = "nota";
    inputNota.dataset.indiceEjercicio = String(indice);
    inputNota.setAttribute("aria-label", `Nota para ${nombre}`);
    campoNota.append(textoNota, inputNota);

    cuerpo.append(campoDescanso, campoNota);
    detalles.append(resumen, cuerpo);
    return detalles;
}

function crearFilaSerie(serie, indiceEjercicio, indiceSerie, nombreEjercicio, totalSeries) {
    const esCalentamiento = serie.tipo === "calentamiento";
    const clase = ["fila-serie"];
    if (serie.completada) clase.push("completada");
    if (esCalentamiento) clase.push("calentamiento");

    const fila = document.createElement("div");
    fila.className = clase.join(" ");

    const cabecera = document.createElement("div");
    cabecera.className = "fila-serie-cabecera";

    const numero = document.createElement("span");
    numero.className = "numero-serie";
    numero.textContent = esCalentamiento ? `Serie ${indiceSerie + 1} · Calentamiento` : `Serie ${indiceSerie + 1}`;

    const acciones = document.createElement("div");
    acciones.className = "acciones-serie";

    const botonTipo = document.createElement("button");
    botonTipo.type = "button";
    botonTipo.className = "chip-serie";
    botonTipo.dataset.accion = "toggle-calentamiento";
    botonTipo.dataset.indice = String(indiceEjercicio);
    botonTipo.dataset.indiceSerie = String(indiceSerie);
    botonTipo.setAttribute("aria-pressed", String(esCalentamiento));
    botonTipo.setAttribute("aria-label", esCalentamiento
        ? `Marcar la serie ${indiceSerie + 1} de ${nombreEjercicio} como efectiva`
        : `Marcar la serie ${indiceSerie + 1} de ${nombreEjercicio} como calentamiento`);
    botonTipo.textContent = esCalentamiento ? "Calent." : "Efectiva";

    const etiquetaCheck = document.createElement("label");
    etiquetaCheck.className = "check-serie";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(serie.completada);
    checkbox.dataset.campo = "completada";
    checkbox.dataset.indiceEjercicio = String(indiceEjercicio);
    checkbox.dataset.indiceSerie = String(indiceSerie);
    checkbox.setAttribute(
        "aria-label",
        `Serie ${indiceSerie + 1} de ${nombreEjercicio} completada`
    );

    const checkVisual = document.createElement("span");
    checkVisual.className = "check-visual";
    checkVisual.setAttribute("aria-hidden", "true");
    checkVisual.appendChild(crearIconoSvg(ICONOS.check));

    etiquetaCheck.append(checkbox, checkVisual);

    const botonCopiar = crearBotonIcono({
        etiqueta: indiceSerie === 0
            ? `Copiar la última serie anterior de ${nombreEjercicio}`
            : `Copiar la serie ${indiceSerie} de ${nombreEjercicio}`,
        ruta: ICONOS.copiar,
        clase: "boton-icono boton-icono-pequeno"
    });
    botonCopiar.dataset.accion = "copiar-serie";
    botonCopiar.dataset.indice = String(indiceEjercicio);
    botonCopiar.dataset.indiceSerie = String(indiceSerie);

    const botonQuitar = crearBotonIcono({
        etiqueta: `Quitar la serie ${indiceSerie + 1} de ${nombreEjercicio}`,
        ruta: ICONOS.borrar,
        peligro: true,
        deshabilitado: totalSeries <= 1,
        clase: "boton-icono boton-icono-pequeno"
    });
    botonQuitar.dataset.accion = "quitar-serie";
    botonQuitar.dataset.indice = String(indiceEjercicio);
    botonQuitar.dataset.indiceSerie = String(indiceSerie);

    if (totalSeries <= 1) {
        botonQuitar.title = "Debe quedar al menos una serie";
    }

    acciones.append(botonTipo, etiquetaCheck, botonCopiar, botonQuitar);
    cabecera.append(numero, acciones);

    const campos = document.createElement("div");
    campos.className = "campos-serie";

    const campoPeso = crearCampoSerie(
        "Peso (kg)",
        "peso",
        "decimal",
        serie.peso,
        indiceEjercicio,
        indiceSerie,
        `Peso de la serie ${indiceSerie + 1} de ${nombreEjercicio}`,
        "kg"
    );

    const campoReps = crearCampoSerie(
        "Reps",
        "reps",
        "numeric",
        serie.reps,
        indiceEjercicio,
        indiceSerie,
        `Repeticiones de la serie ${indiceSerie + 1} de ${nombreEjercicio}`,
        "reps"
    );

    const campoRpe = crearCampoSerie(
        "RPE",
        "rpe",
        "decimal",
        serie.rpe,
        indiceEjercicio,
        indiceSerie,
        `RPE de la serie ${indiceSerie + 1} de ${nombreEjercicio}`,
        "1-10"
    );

    const campoRir = crearCampoSerie(
        "RIR",
        "rir",
        "numeric",
        serie.rir,
        indiceEjercicio,
        indiceSerie,
        `RIR de la serie ${indiceSerie + 1} de ${nombreEjercicio}`,
        "0-10"
    );

    campos.append(campoPeso, campoReps, campoRpe, campoRir);
    fila.append(cabecera, campos);

    return fila;
}

function crearCampoSerie(etiquetaTexto, campo, modoEntrada, valor, indiceEjercicio, indiceSerie, etiquetaAccesible, placeholder) {
    const etiqueta = document.createElement("label");
    etiqueta.className = "campo-serie";

    const texto = document.createElement("span");
    texto.textContent = etiquetaTexto;

    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = modoEntrada;
    input.autocomplete = "off";
    input.value = String(valor ?? "");
    input.placeholder = placeholder;
    input.dataset.campo = campo;
    input.dataset.indiceEjercicio = String(indiceEjercicio);
    input.dataset.indiceSerie = String(indiceSerie);
    input.setAttribute("aria-label", etiquetaAccesible);
    input.setAttribute("enterkeyhint", "next");

    etiqueta.append(texto, input);
    return etiqueta;
}

// ---------------------------------------------------------------------------
// Interacción con la sesión
// ---------------------------------------------------------------------------

function manejarClickEntrenamiento(evento) {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) {
        return;
    }

    const indiceEjercicio = Number(boton.dataset.indice);
    const ejercicio = estado.ejercicios[indiceEjercicio];

    if (!ejercicio) {
        return;
    }

    const accion = boton.dataset.accion;

    if (accion === "ver-ficha") {
        document.dispatchEvent(new CustomEvent("ironpulse:abrir-detalle-ejercicio", {
            detail: { ejercicioId: ejercicio.ejercicioId }
        }));
        return;
    }

    if (accion === "quitar-ejercicio") {
        estado.ejercicios.splice(indiceEjercicio, 1);
        renderizarEntrenar();
        autoguardarBorrador();
        return;
    }

    if (accion === "agregar-serie") {
        if (ejercicio.series.length >= MAXIMO_SERIES_EJERCICIO) {
            mostrarAviso(`Has alcanzado el máximo de ${MAXIMO_SERIES_EJERCICIO} series para este ejercicio.`, "error");
            return;
        }

        ejercicio.series.push(crearSerieVacia());
        renderizarEntrenar();
        autoguardarBorrador();
        enfocarCampo(indiceEjercicio, ejercicio.series.length - 1, "peso");
        return;
    }

    if (accion === "aplicar-recomendacion") {
        aplicarRecomendacion(indiceEjercicio);
        return;
    }

    const indiceSerie = Number(boton.dataset.indiceSerie);
    const serie = ejercicio.series[indiceSerie];

    if (!serie) {
        return;
    }

    if (accion === "toggle-calentamiento") {
        serie.tipo = serie.tipo === "calentamiento" ? "efectiva" : "calentamiento";
        renderizarEntrenar();
        autoguardarBorrador();
        return;
    }

    if (accion === "quitar-serie") {
        if (ejercicio.series.length <= 1) {
            return;
        }

        ejercicio.series.splice(indiceSerie, 1);
        renderizarEntrenar();
        autoguardarBorrador();
        return;
    }

    if (accion === "copiar-serie") {
        copiarSerie(indiceEjercicio, indiceSerie);
    }
}

function aplicarRecomendacion(indiceEjercicio) {
    const datos = cargarDatos();
    const ejercicioEstado = estado.ejercicios[indiceEjercicio];
    const ejercicio = ejercicioEstado
        ? obtenerEjercicio(ejercicioEstado.ejercicioId, datos.ejerciciosPropios)
        : null;

    if (!ejercicioEstado || !ejercicio) {
        mostrarAviso("No se pudo calcular la recomendación de este ejercicio.", "error");
        return;
    }

    const recomendacion = calcularRecomendacionPara(ejercicioEstado, ejercicio, datos);

    if (!recomendacion.series.some((serie) => serie.pesoRecomendado !== null)) {
        mostrarAviso("Aún no hay datos suficientes para proponer una carga. Registra series o usa el peso inicial de la rutina.", "aviso");
        return;
    }

    ejercicioEstado.series.forEach((serie, posicion) => {
        const propuesta = recomendacion.series[posicion] ?? recomendacion.series.at(-1);
        if (!propuesta || propuesta.pesoRecomendado === null) {
            return;
        }
        serie.peso = String(propuesta.pesoRecomendado).replace(".", ",");
        serie.reps = String(propuesta.repsObjetivo);
        serie.completada = false;
    });

    renderizarEntrenar();
    autoguardarBorrador();
    mostrarAviso("Propuesta aplicada. Ajusta cualquier serie manualmente si lo necesitas.", "exito");
}

function manejarEntradaSerie(evento) {
    const input = evento.target.closest("input[data-campo]");
    if (!input) {
        return;
    }

    const campo = input.dataset.campo;
    const indiceEjercicio = Number(input.dataset.indiceEjercicio);
    const ejercicio = estado.ejercicios[indiceEjercicio];

    if (!ejercicio) {
        return;
    }

    if (campo === "nota") {
        ejercicio.nota = input.value.slice(0, 240);
        autoguardarBorrador();
        return;
    }

    const indiceSerie = Number(input.dataset.indiceSerie);
    const serie = ejercicio.series[indiceSerie];

    if (!serie || !["peso", "reps", "rpe", "rir"].includes(campo)) {
        return;
    }

    serie[campo] = input.value;
    input.removeAttribute("aria-invalid");
    autoguardarBorrador();
}

function manejarCambioSerie(evento) {
    const input = evento.target.closest("input[data-campo]");
    if (!input) {
        return;
    }

    const campo = input.dataset.campo;
    const indiceEjercicio = Number(input.dataset.indiceEjercicio);
    const ejercicio = estado.ejercicios[indiceEjercicio];

    if (!ejercicio) {
        return;
    }

    if (campo === "descansoSeg") {
        const numero = Math.round(convertirNumeroDecimal(input.value));
        const valor = Number.isFinite(numero) ? Math.max(0, Math.min(900, numero)) : 90;
        ejercicio.descansoSeg = valor;
        input.value = String(valor);
        autoguardarBorrador();
        renderizarEntrenar();
        return;
    }

    if (campo === "nota") {
        ejercicio.nota = input.value.trim().slice(0, 240);
        input.value = ejercicio.nota;
        autoguardarBorrador();
        return;
    }

    const indiceSerie = Number(input.dataset.indiceSerie);
    const serie = ejercicio.series[indiceSerie];

    if (!serie) {
        return;
    }

    if (campo === "completada") {
        const checkbox = input;
        serie.completada = checkbox.checked;
        checkbox.closest(".fila-serie")?.classList.toggle("completada", checkbox.checked);
        autoguardarBorrador();

        if (checkbox.checked && ejercicio.descansoSeg > 0) {
            const ejercicioInfo = obtenerEjercicio(ejercicio.ejercicioId, cargarDatos().ejerciciosPropios);
            iniciarDescanso(ejercicio.descansoSeg, `${ejercicioInfo?.nombre ?? "Ejercicio"} · serie ${indiceSerie + 1}`);
        }
        return;
    }

    if (campo === "rpe" || campo === "rir") {
        const texto = input.value.trim().replace(",", ".");
        if (texto === "") {
            serie[campo] = "";
            input.removeAttribute("aria-invalid");
        } else {
            const numero = convertirNumeroDecimal(texto);
            const minimo = campo === "rpe" ? 1 : 0;
            const maximo = 10;
            if (Number.isFinite(numero) && numero >= minimo && numero <= maximo) {
                serie[campo] = String(numero).replace(".", ",");
                input.removeAttribute("aria-invalid");
            } else {
                input.setAttribute("aria-invalid", "true");
            }
        }
        autoguardarBorrador();
    }
}

function copiarSerie(indiceEjercicio, indiceSerie) {
    const ejercicio = estado.ejercicios[indiceEjercicio];
    if (!ejercicio) {
        return;
    }

    let origen = null;

    if (indiceSerie > 0) {
        origen = ejercicio.series[indiceSerie - 1];
    } else {
        const datos = cargarDatos();
        const ultimaVez = obtenerUltimaVez(
            ejercicio.ejercicioId,
            datos.entrenos,
            estado.entrenoId,
            datos.ejerciciosPropios
        );
        origen = ultimaVez?.series.at(-1) ?? null;
    }

    if (!origen) {
        mostrarAviso("No hay una serie anterior para copiar.", "aviso");
        return;
    }

    const destino = ejercicio.series[indiceSerie];
    destino.peso = String(origen.peso).replace(".", ",");
    destino.reps = String(origen.reps);
    destino.rpe = origen.rpe === null || origen.rpe === undefined ? "" : String(origen.rpe).replace(".", ",");
    destino.rir = origen.rir === null || origen.rir === undefined ? "" : String(origen.rir);
    destino.completada = false;

    renderizarEntrenar();
    autoguardarBorrador();
    enfocarCampo(indiceEjercicio, indiceSerie, "peso");
}

// ---------------------------------------------------------------------------
// Temporizador de descanso
// ---------------------------------------------------------------------------

function leerTemporizadorGuardado() {
    try {
        const texto = localStorage.getItem(CLAVE_TEMPORIZADOR);
        if (!texto) {
            return null;
        }
        const valor = JSON.parse(texto);
        if (!valor || typeof valor !== "object") {
            return null;
        }
        const totalSeg = Number(valor.totalSeg);
        const restanteMs = Number(valor.restanteMs);
        if (!Number.isFinite(totalSeg) || totalSeg <= 0) {
            return null;
        }
        return {
            totalSeg: Math.round(totalSeg),
            restanteMs: Number.isFinite(restanteMs) && restanteMs > 0 ? restanteMs : totalSeg * 1000,
            corriendo: Boolean(valor.corriendo),
            finEn: Number(valor.finEn) || 0,
            etiqueta: typeof valor.etiqueta === "string" ? valor.etiqueta.slice(0, 80) : "Descanso"
        };
    } catch (error) {
        console.warn("No se pudo leer el temporizador de descanso.", error);
        return null;
    }
}

function guardarTemporizador() {
    try {
        if (temporizador) {
            localStorage.setItem(CLAVE_TEMPORIZADOR, JSON.stringify(temporizador));
        } else {
            localStorage.removeItem(CLAVE_TEMPORIZADOR);
        }
    } catch (error) {
        console.warn("No se pudo guardar el temporizador de descanso.", error);
    }
}

function restaurarTemporizador() {
    const guardado = leerTemporizadorGuardado();
    if (!guardado) {
        return;
    }

    if (guardado.corriendo && guardado.finEn <= Date.now()) {
        try {
            localStorage.removeItem(CLAVE_TEMPORIZADOR);
        } catch (error) {
            console.warn("No se pudo limpiar el temporizador caducado.", error);
        }
        return;
    }

    temporizador = guardado;
    iniciarIntervaloTemporizador();
    renderizarTemporizador();
}

function iniciarIntervaloTemporizador() {
    if (temporizador?.intervalo) {
        window.clearInterval(temporizador.intervalo);
    }
    if (!temporizador) {
        return;
    }
    temporizador.intervalo = window.setInterval(actualizarTemporizador, 250);
}

function restanteTemporizador() {
    if (!temporizador) {
        return 0;
    }
    if (temporizador.corriendo) {
        return Math.max(0, temporizador.finEn - Date.now());
    }
    return Math.max(0, temporizador.restanteMs);
}

function iniciarDescanso(segundos, etiqueta = "Descanso") {
    if (!Number.isFinite(segundos) || segundos <= 0) {
        return;
    }
    if (temporizador?.intervalo) {
        window.clearInterval(temporizador.intervalo);
    }
    temporizador = {
        totalSeg: Math.round(segundos),
        restanteMs: Math.round(segundos * 1000),
        corriendo: true,
        finEn: Date.now() + Math.round(segundos * 1000),
        etiqueta,
        intervalo: null
    };
    guardarTemporizador();
    iniciarIntervaloTemporizador();
    renderizarTemporizador();
}

function actualizarTemporizador() {
    if (!temporizador) {
        return;
    }
    if (temporizador.corriendo && restanteTemporizador() <= 0) {
        terminarDescanso({ aviso: true });
        return;
    }
    renderizarTemporizador();
}

function alternarPausaDescanso() {
    if (!temporizador) {
        return;
    }
    if (temporizador.corriendo) {
        temporizador.restanteMs = restanteTemporizador();
        temporizador.corriendo = false;
        temporizador.finEn = 0;
    } else {
        temporizador.corriendo = true;
        temporizador.finEn = Date.now() + temporizador.restanteMs;
    }
    guardarTemporizador();
    renderizarTemporizador();
}

function reiniciarDescanso() {
    if (!temporizador) {
        return;
    }
    temporizador.restanteMs = temporizador.totalSeg * 1000;
    temporizador.corriendo = true;
    temporizador.finEn = Date.now() + temporizador.totalSeg * 1000;
    guardarTemporizador();
    renderizarTemporizador();
}

function anadirQuinceSegundos() {
    if (!temporizador) {
        return;
    }
    if (temporizador.corriendo) {
        temporizador.finEn += 15000;
    } else {
        temporizador.restanteMs += 15000;
    }
    temporizador.totalSeg = Math.max(temporizador.totalSeg, Math.ceil(restanteTemporizador() / 1000));
    guardarTemporizador();
    renderizarTemporizador();
}

function terminarDescanso({ aviso = true } = {}) {
    if (temporizador?.intervalo) {
        window.clearInterval(temporizador.intervalo);
    }
    temporizador = null;
    guardarTemporizador();
    renderizarTemporizador();

    if (aviso) {
        mostrarAviso("Descanso terminado. Siguiente serie.", "info", 4000);
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
            navigator.vibrate?.([120, 60, 120]);
        }
    }
}

function renderizarTemporizador() {
    const barra = document.getElementById("temporizador-descanso");
    if (!barra) {
        return;
    }

    if (!temporizador) {
        barra.hidden = true;
        return;
    }

    barra.hidden = false;
    barra.classList.toggle("pausado", !temporizador.corriendo);

    const restante = restanteTemporizador();
    const totalMs = Math.max(1, temporizador.totalSeg * 1000);
    const segundos = Math.ceil(restante / 1000);
    const minutos = Math.floor(segundos / 60);
    const resto = segundos % 60;

    const tiempo = document.getElementById("temporizador-tiempo");
    if (tiempo) {
        tiempo.textContent = `${minutos}:${String(resto).padStart(2, "0")}`;
    }

    const etiqueta = document.getElementById("temporizador-etiqueta");
    if (etiqueta) {
        etiqueta.textContent = temporizador.corriendo ? temporizador.etiqueta : `${temporizador.etiqueta} · en pausa`;
    }

    const progreso = document.getElementById("temporizador-progreso");
    if (progreso) {
        progreso.style.width = `${Math.min(100, Math.max(0, (restante / totalMs) * 100))}%`;
    }

    const botonPausar = document.getElementById("btn-descanso-pausar");
    if (botonPausar) {
        botonPausar.textContent = temporizador.corriendo ? "Pausar" : "Reanudar";
    }
}

// ---------------------------------------------------------------------------
// Borrador
// ---------------------------------------------------------------------------

function recuperarBorrador() {
    const datos = cargarDatos();
    const borrador = datos.borrador;

    if (!borrador || (borrador.ejercicios.length === 0 && !borrador.entrenoId)) {
        estado = crearEstadoVacio();
        return false;
    }

    estado = {
        fecha: borrador.fecha,
        ejercicios: borrador.ejercicios.map(normalizarEjercicioBorrador),
        entrenoId: borrador.entrenoId,
        rutinaId: borrador.rutinaId ?? null,
        diaId: borrador.diaId ?? null,
        nombreDia: borrador.nombreDia ?? null,
        inicioEn: borrador.inicioEn ?? Date.now()
    };

    return true;
}

function autoguardarBorrador() {
    const datos = cargarDatos();
    datos.borrador = crearBorradorDesdeEstado();

    if (!guardarDatos(datos)) {
        if (!errorAutoguardadoMostrado) {
            mostrarAviso("No se pudo guardar el borrador. Revisa el almacenamiento del dispositivo.", "error", 6000);
            errorAutoguardadoMostrado = true;
        }
        return;
    }

    errorAutoguardadoMostrado = false;
    actualizarCabeceraEntrenamiento();
    actualizarInfoSesion();
}

function crearBorradorDesdeEstado() {
    if (estado.ejercicios.length === 0 && !estado.entrenoId) {
        return null;
    }

    const borrador = {
        fecha: estado.fecha,
        entrenoId: estado.entrenoId,
        ejercicios: estado.ejercicios.map((ejercicio) => ({
            ejercicioId: ejercicio.ejercicioId,
            series: ejercicio.series.map((serie) => ({
                peso: String(serie.peso ?? "").slice(0, 12),
                reps: String(serie.reps ?? "").slice(0, 4),
                completada: Boolean(serie.completada),
                rpe: String(serie.rpe ?? "").slice(0, 4),
                rir: String(serie.rir ?? "").slice(0, 4),
                tipo: serie.tipo === "calentamiento" ? "calentamiento" : "efectiva"
            })),
            descansoSeg: ejercicio.descansoSeg,
            nota: ejercicio.nota ?? "",
            superserie: ejercicio.superserie ?? null
        }))
    };

    if (estado.rutinaId) borrador.rutinaId = estado.rutinaId;
    if (estado.diaId) borrador.diaId = estado.diaId;
    if (estado.nombreDia) borrador.nombreDia = estado.nombreDia;
    if (estado.inicioEn) borrador.inicioEn = estado.inicioEn;

    return borrador;
}

function manejarCambioFecha(evento) {
    if (!esFechaISOValida(evento.target.value)) {
        mostrarAviso("Selecciona una fecha válida.", "error");
        evento.target.value = estado.fecha;
        return;
    }

    estado.fecha = evento.target.value;
    autoguardarBorrador();
    renderizarEntrenar();
}

// ---------------------------------------------------------------------------
// Validación y guardado
// ---------------------------------------------------------------------------

export function validarEntreno(borrador, nombresPorId = {}) {
    const nombres = nombresPorId && typeof nombresPorId === "object" ? nombresPorId : {};

    if (!borrador || !esFechaISOValida(borrador.fecha)) {
        return {
            valido: false,
            error: "Selecciona una fecha válida para el entrenamiento."
        };
    }

    if (!Array.isArray(borrador.ejercicios) || borrador.ejercicios.length === 0) {
        return {
            valido: false,
            error: "Añade al menos un ejercicio al entrenamiento."
        };
    }

    const ejercicios = [];
    let totalSeries = 0;
    let totalSeriesEfectivas = 0;

    for (let indiceEjercicio = 0; indiceEjercicio < borrador.ejercicios.length; indiceEjercicio += 1) {
        const ejercicio = borrador.ejercicios[indiceEjercicio];

        if (!ejercicio || typeof ejercicio !== "object") {
            return {
                valido: false,
                error: "Hay un ejercicio no válido en el entrenamiento."
            };
        }

        const nombre = nombres[ejercicio.ejercicioId] ?? "este ejercicio";

        if (!ejercicio.ejercicioId) {
            return {
                valido: false,
                error: "Hay un ejercicio no válido en el entrenamiento."
            };
        }

        if (!Array.isArray(ejercicio.series) || ejercicio.series.length === 0) {
            return {
                valido: false,
                error: `Añade al menos una serie a ${nombre}.`,
                indiceEjercicio
            };
        }

        const seriesValidas = [];

        for (let indiceSerie = 0; indiceSerie < ejercicio.series.length; indiceSerie += 1) {
            const serie = ejercicio.series[indiceSerie];

            if (!serie || typeof serie !== "object") {
                return {
                    valido: false,
                    error: `Hay una serie no válida en ${nombre}.`,
                    indiceEjercicio,
                    indiceSerie
                };
            }

            const pesoTexto = String(serie.peso ?? "").trim();
            const repsTexto = String(serie.reps ?? "").trim();

            if (pesoTexto === "" && repsTexto === "") {
                continue;
            }

            if (pesoTexto === "") {
                return {
                    valido: false,
                    error: `Completa el peso de la serie ${indiceSerie + 1} de ${nombre}.`,
                    indiceEjercicio,
                    indiceSerie,
                    campo: "peso"
                };
            }

            if (repsTexto === "") {
                return {
                    valido: false,
                    error: `Completa las repeticiones de la serie ${indiceSerie + 1} de ${nombre}.`,
                    indiceEjercicio,
                    indiceSerie,
                    campo: "reps"
                };
            }

            const peso = convertirNumeroDecimal(pesoTexto);
            if (!Number.isFinite(peso) || peso < 0.5 || peso > 500) {
                return {
                    valido: false,
                    error: `El peso debe estar entre 0,5 y 500 kg en la serie ${indiceSerie + 1} de ${nombre}.`,
                    indiceEjercicio,
                    indiceSerie,
                    campo: "peso"
                };
            }

            const reps = convertirNumeroDecimal(repsTexto);
            if (!Number.isInteger(reps) || reps < 1 || reps > 30) {
                return {
                    valido: false,
                    error: `Las repeticiones deben ser un número entero entre 1 y 30 en la serie ${indiceSerie + 1} de ${nombre}.`,
                    indiceEjercicio,
                    indiceSerie,
                    campo: "reps"
                };
            }

            const normalizada = { peso, reps };
            const tipo = serie.tipo === "calentamiento" ? "calentamiento" : "efectiva";
            if (tipo === "calentamiento") {
                normalizada.tipo = "calentamiento";
            }

            const rpeTexto = String(serie.rpe ?? "").trim().replace(",", ".");
            if (rpeTexto !== "") {
                const rpe = convertirNumeroDecimal(rpeTexto);
                if (!Number.isFinite(rpe) || rpe < 1 || rpe > 10) {
                    return {
                        valido: false,
                        error: `El RPE debe estar entre 1 y 10 en la serie ${indiceSerie + 1} de ${nombre}.`,
                        indiceEjercicio,
                        indiceSerie,
                        campo: "rpe"
                    };
                }
                normalizada.rpe = rpe;
            }

            const rirTexto = String(serie.rir ?? "").trim().replace(",", ".");
            if (rirTexto !== "") {
                const rir = convertirNumeroDecimal(rirTexto);
                if (!Number.isFinite(rir) || rir < 0 || rir > 10) {
                    return {
                        valido: false,
                        error: `El RIR debe estar entre 0 y 10 en la serie ${indiceSerie + 1} de ${nombre}.`,
                        indiceEjercicio,
                        indiceSerie,
                        campo: "rir"
                    };
                }
                normalizada.rir = rir;
            }

            seriesValidas.push(normalizada);
            totalSeries += 1;
            if (tipo !== "calentamiento") {
                totalSeriesEfectivas += 1;
            }
        }

        if (seriesValidas.length === 0) {
            return {
                valido: false,
                error: `Añade al menos una serie con datos a ${nombre}.`,
                indiceEjercicio
            };
        }

        if (!seriesValidas.some((serie) => serie.tipo !== "calentamiento")) {
            return {
                valido: false,
                error: `Añade al menos una serie efectiva a ${nombre} (las de calentamiento no cuentan).`,
                indiceEjercicio
            };
        }

        const ejercicioFinal = {
            ejercicioId: ejercicio.ejercicioId,
            series: seriesValidas
        };
        const nota = String(ejercicio.nota ?? "").trim().slice(0, 240);
        if (nota) {
            ejercicioFinal.nota = nota;
        }

        ejercicios.push(ejercicioFinal);
    }

    return {
        valido: true,
        totalSeries,
        totalSeriesEfectivas,
        datos: {
            fecha: borrador.fecha,
            ejercicios
        }
    };
}

function calcularDuracionSesion() {
    if (!estado.inicioEn) {
        return null;
    }
    const minutos = Math.round((Date.now() - estado.inicioEn) / 60000);
    return Math.max(1, Math.min(1440, minutos));
}

function guardarEntrenamiento() {
    const datos = cargarDatos();
    const todosLosEjercicios = obtenerTodosLosEjercicios(datos.ejerciciosPropios);
    const nombresPorId = Object.fromEntries(
        todosLosEjercicios.map((ejercicio) => [ejercicio.id, ejercicio.nombre])
    );
    const validacion = validarEntreno(estado, nombresPorId);

    if (!validacion.valido) {
        mostrarAviso(validacion.error, "error", 5200);
        enfocarErrorValidacion(validacion);
        return;
    }

    const recordsAntes = calcularMapaRecords(datos.entrenos);
    const resumenXPAntes = calcularResumenXP(datos.entrenos, recordsAntes);
    const estabaEditando = Boolean(estado.entrenoId);
    const entreno = {
        id: estado.entrenoId ?? generarIdEntreno(),
        fecha: validacion.datos.fecha,
        ejercicios: validacion.datos.ejercicios
    };

    const duracion = calcularDuracionSesion();
    if (duracion) {
        entreno.duracionMin = duracion;
    }

    if (estado.rutinaId) entreno.rutinaId = estado.rutinaId;
    if (estado.diaId) entreno.diaId = estado.diaId;
    if (estado.nombreDia) entreno.nombreDia = estado.nombreDia;

    if (estabaEditando) {
        const indice = datos.entrenos.findIndex((item) => item.id === estado.entrenoId);
        const original = indice >= 0 ? datos.entrenos[indice] : null;

        if (original?.duracionMin) {
            entreno.duracionMin = original.duracionMin;
        }
        if (!entreno.rutinaId && original?.rutinaId) entreno.rutinaId = original.rutinaId;
        if (!entreno.diaId && original?.diaId) entreno.diaId = original.diaId;
        if (!entreno.nombreDia && original?.nombreDia) entreno.nombreDia = original.nombreDia;

        if (indice >= 0) {
            datos.entrenos[indice] = entreno;
        } else {
            datos.entrenos.push(entreno);
        }
    } else {
        datos.entrenos.push(entreno);
    }

    datos.borrador = null;

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar el entrenamiento en este dispositivo.", "error", 6000);
        return;
    }

    terminarDescanso({ aviso: false });

    const datosGuardados = cargarDatos();
    const recordsDespues = calcularMapaRecords(datosGuardados.entrenos);
    const resumenXPDespues = calcularResumenXP(datosGuardados.entrenos, recordsDespues);
    const recordsDelEntreno = recordsDespues.get(entreno.id) ?? new Set();
    const racha = calcularRachas(datosGuardados.entrenos, datosGuardados.ajustes.objetivoSemanal);
    const subidasRango = comprobarSubidasRango(datosGuardados);
    const resumen = {
        entreno,
        ejerciciosPropios: datosGuardados.ejerciciosPropios,
        records: recordsDelEntreno,
        prs: calcularRecordsPersonales(datosGuardados, 100).filter((pr) => pr.entrenoId === entreno.id),
        subidasRango,
        totalSeries: validacion.totalSeriesEfectivas,
        resumenEntreno: resumirEntreno(entreno),
        estabaEditando,
        xpGanado: resumenXPDespues.total - resumenXPAntes.total,
        nivelAntes: resumenXPAntes.nivel.nivel,
        nivelDespues: resumenXPDespues.nivel.nivel,
        racha
    };

    estado = crearEstadoVacio();
    renderizarEntrenar();
    renderizarHistorial();
    navegar("historial");
    mostrarResumenEntrenamiento(resumen);
}

function crearBloqueSubidasRango(subidas) {
    const bloque = document.createElement("section");
    bloque.className = "resumen-rangos-subida";
    bloque.setAttribute("role", "status");

    const titulo = document.createElement("p");
    titulo.className = "etiqueta-superior";
    titulo.textContent = "Subida de rango";

    const lista = document.createElement("div");
    lista.className = "resumen-rangos-lista";

    subidas.forEach((subida) => {
        const item = document.createElement("div");
        item.className = `resumen-rango-item ${subida.nuevo.clase ?? ""}`.trim();

        const nombre = document.createElement("strong");
        nombre.textContent = subida.tipo === "global" ? "Rango global" : subida.nombre;

        const cambio = document.createElement("span");
        cambio.textContent = `${subida.anterior.nombre} → ${subida.nuevo.nombre}`;

        item.append(nombre, cambio);
        lista.appendChild(item);
    });

    bloque.append(titulo, lista);
    return bloque;
}

function crearBloqueResumenEntreno(resumen) {
    const resumenEntreno = resumen.resumenEntreno ?? resumirEntreno(resumen.entreno);
    const bloque = document.createElement("div");
    bloque.className = "resumen-metricas";

    const metricas = [
        ["Duración", resumenEntreno.duracionMin ? `${resumenEntreno.duracionMin} min` : "Sin registrar"],
        ["Series efectivas", String(resumen.totalSeries)],
        ["Volumen", `${formatearNumero(resumenEntreno.volumen, 0)} kg`],
        ["Ejercicios", String(resumenEntreno.totalEjercicios)]
    ];

    metricas.forEach(([etiqueta, valor]) => {
        const item = document.createElement("div");
        item.className = "resumen-metrica";
        const textoEtiqueta = document.createElement("span");
        textoEtiqueta.textContent = etiqueta;
        const textoValor = document.createElement("strong");
        textoValor.textContent = valor;
        item.append(textoEtiqueta, textoValor);
        bloque.appendChild(item);
    });

    return bloque;
}

function mostrarResumenEntrenamiento(resumen) {
    const dialogo = document.getElementById("dialogo-resumen");
    const contenido = document.getElementById("contenido-resumen");

    if (!dialogo || !contenido) {
        mostrarAviso(
            resumen.estabaEditando
                ? "Entrenamiento actualizado."
                : "Entrenamiento guardado.",
            "exito"
        );
        return;
    }

    contenido.replaceChildren();

    // Subidas de rango destacadas.
    if (Array.isArray(resumen.subidasRango) && resumen.subidasRango.length > 0) {
        contenido.appendChild(crearBloqueSubidasRango(resumen.subidasRango));
    }

    const bloqueXP = document.createElement("section");
    bloqueXP.className = "resumen-xp";

    const etiquetaXP = document.createElement("p");
    etiquetaXP.className = "etiqueta-superior";
    etiquetaXP.textContent = "Experiencia";

    const valorXP = document.createElement("h3");
    valorXP.className = resumen.xpGanado < 0 ? "resumen-xp-negativo" : "resumen-xp-positivo";
    valorXP.textContent = `${resumen.xpGanado >= 0 ? "+" : ""}${resumen.xpGanado} XP`;

    const detalleNivel = document.createElement("p");
    if (resumen.nivelDespues > resumen.nivelAntes) {
        detalleNivel.textContent = `Has subido al nivel ${resumen.nivelDespues}.`;
    } else if (resumen.nivelDespues < resumen.nivelAntes) {
        detalleNivel.textContent = `Tu nivel se ha ajustado al ${resumen.nivelDespues}.`;
    } else {
        detalleNivel.textContent = `Nivel actual: ${resumen.nivelDespues}.`;
    }

    bloqueXP.append(etiquetaXP, valorXP, detalleNivel);

    const textoRacha = resumen.racha.racha === 0
        ? "Sin racha semanal"
        : `Racha actual: ${resumen.racha.racha} ${resumen.racha.racha === 1 ? "semana" : "semanas"}`;
    const bloqueRacha = document.createElement("p");
    bloqueRacha.className = "resumen-racha";
    bloqueRacha.textContent = `${textoRacha} · Esta semana: ${resumen.racha.entrenosSemanaActual}/${resumen.racha.objetivoSemanal} entrenamientos`;
    bloqueXP.appendChild(bloqueRacha);
    contenido.appendChild(bloqueXP);

    contenido.appendChild(crearBloqueResumenEntreno(resumen));

    const prs = Array.isArray(resumen.prs) ? resumen.prs : [];
    if (prs.length > 0) {
        const tituloPR = document.createElement("h3");
        tituloPR.className = "resumen-subtitulo";
        tituloPR.textContent = "Récords de la sesión";

        const listaPR = document.createElement("div");
        listaPR.className = "resumen-prs";

        prs.slice(0, 6).forEach((pr) => {
            const item = document.createElement("div");
            item.className = "resumen-pr";
            const nombre = document.createElement("strong");
            nombre.textContent = pr.nombre;
            const detalle = document.createElement("span");
            const valor = pr.tipo === "reps"
                ? `${pr.valor} reps`
                : pr.tipo === "volumen"
                    ? `${formatearNumero(pr.valor, 0)} kg`
                    : `${formatearNumero(pr.valor, 1)} kg`;
            detalle.textContent = `${pr.etiqueta}: ${valor}${pr.anterior !== null && pr.tipo !== "primer-registro" ? ` (antes ${formatearNumero(pr.anterior, 1)})` : ""}`;
            item.append(nombre, detalle);
            listaPR.appendChild(item);
        });

        contenido.append(tituloPR, listaPR);
    }

    const tituloEjercicios = document.createElement("h3");
    tituloEjercicios.className = "resumen-subtitulo";
    tituloEjercicios.textContent = "Tus ejercicios";
    contenido.appendChild(tituloEjercicios);

    const lista = document.createElement("div");
    lista.className = "resumen-lista";

    resumen.entreno.ejercicios.forEach((ejercicioEntreno) => {
        const ejercicio = obtenerEjercicio(ejercicioEntreno.ejercicioId, resumen.ejerciciosPropios);
        const mejor = obtenerMejorSerie(ejercicioEntreno.series);

        const fila = document.createElement("article");
        fila.className = "resumen-ejercicio";

        const cabecera = document.createElement("div");
        cabecera.className = "resumen-ejercicio-cabecera";

        const bloqueNombre = document.createElement("div");
        const nombre = document.createElement("h4");
        nombre.textContent = ejercicio?.nombre ?? "Ejercicio eliminado";

        const grupo = document.createElement("span");
        grupo.className = "etiqueta-grupo";
        grupo.textContent = ejercicio?.grupo ?? "Sin grupo";

        bloqueNombre.append(nombre, grupo);

        if (resumen.records.has(ejercicioEntreno.ejercicioId)) {
            const marca = document.createElement("span");
            marca.className = "etiqueta-pr";
            marca.textContent = "Récord";
            marca.setAttribute("aria-label", "Récord personal");
            bloqueNombre.appendChild(marca);
        }

        cabecera.appendChild(bloqueNombre);

        const datos = document.createElement("p");
        datos.className = "resumen-ejercicio-datos";
        if (mejor) {
            datos.textContent = `Mejor serie efectiva: ${formatearNumero(mejor.peso, 1)} kg × ${mejor.reps} · 1RM: ${formatearNumero(mejor.rm, 1)} kg`;
        } else {
            datos.textContent = "Sin series efectivas.";
        }

        fila.append(cabecera, datos);
        lista.appendChild(fila);
    });

    contenido.appendChild(lista);

    const nota = document.createElement("p");
    nota.className = "resumen-nota";
    nota.textContent = resumen.estabaEditando
        ? "Los récords, rangos y el XP se han recalculado con el historial actual."
        : "Los récords, rangos y el XP ya están guardados en este dispositivo.";
    contenido.appendChild(nota);

    const acciones = document.createElement("div");
    acciones.className = "resumen-acciones";

    const botonInicio = document.createElement("button");
    botonInicio.type = "button";
    botonInicio.className = "boton boton-primario boton-ancho";
    botonInicio.textContent = "Volver a Inicio";
    botonInicio.addEventListener("click", () => {
        dialogo.close();
        navegar("inicio");
    });

    const botonHistorial = document.createElement("button");
    botonHistorial.type = "button";
    botonHistorial.className = "boton boton-secundario boton-ancho";
    botonHistorial.textContent = "Ver historial";
    botonHistorial.addEventListener("click", () => {
        dialogo.close();
        navegar("historial");
    });

    acciones.append(botonInicio, botonHistorial);
    contenido.appendChild(acciones);

    if (dialogo.open) {
        dialogo.close();
    }

    dialogo.showModal();
}

function enfocarErrorValidacion(validacion) {
    const campoTabla = document.getElementById("fecha-entrenamiento");

    if (validacion.indiceEjercicio === undefined) {
        campoTabla?.focus();
        return;
    }

    if (validacion.campo) {
        enfocarCampo(validacion.indiceEjercicio, validacion.indiceSerie, validacion.campo, true);
        return;
    }

    const boton = document.querySelector(
        `#lista-entrenamiento button[data-accion="agregar-serie"][data-indice="${validacion.indiceEjercicio}"]`
    );
    boton?.focus();
}

function enfocarCampo(indiceEjercicio, indiceSerie, campo, marcarError = false) {
    requestAnimationFrame(() => {
        const selector = [
            "#lista-entrenamiento input",
            `[data-indice-ejercicio="${indiceEjercicio}"]`,
            `[data-indice-serie="${indiceSerie}"]`,
            `[data-campo="${campo}"]`
        ].join("");

        const input = document.querySelector(selector);
        if (input) {
            if (marcarError) {
                input.setAttribute("aria-invalid", "true");
            }
            input.scrollIntoView({ block: "center", behavior: "smooth" });
            input.focus({ preventScroll: true });
        }
    });
}

async function descartarTrabajoActual(titulo, mensaje, textoAceptar) {
    const confirmado = await confirmarAccion({
        titulo,
        mensaje,
        textoAceptar
    });

    if (!confirmado) {
        return;
    }

    const datos = cargarDatos();
    datos.borrador = null;

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo borrar el borrador en este dispositivo.", "error");
        return;
    }

    terminarDescanso({ aviso: false });
    estado = crearEstadoVacio();
    renderizarEntrenar();
    mostrarAviso("Borrador descartado.", "exito");
}

function obtenerUltimaVez(ejercicioId, entrenos, idExcluido = null, ejerciciosPropios = []) {
    const ordenados = [...entrenos].sort(compararEntrenosDescendente);

    for (const entreno of ordenados) {
        if (entreno.id === idExcluido) {
            continue;
        }

        const ejercicio = entreno.ejercicios.find((item) => item.ejercicioId === ejercicioId);

        if (ejercicio && ejercicio.series.length > 0) {
            const efectivas = ejercicio.series.filter((serie) => serie.tipo !== "calentamiento");
            return {
                fecha: entreno.fecha,
                series: efectivas.length > 0 ? efectivas : ejercicio.series
            };
        }
    }

    return null;
}

// ---------------------------------------------------------------------------
// Historial
// ---------------------------------------------------------------------------

export function renderizarHistorial() {
    const lista = document.getElementById("lista-historial");
    const resumen = document.getElementById("resumen-historial");

    if (!lista || !resumen) {
        return;
    }

    const datos = cargarDatos();
    const entrenos = [...datos.entrenos].sort(compararEntrenosDescendente);
    const records = calcularMapaRecords(datos.entrenos);

    lista.replaceChildren();
    resumen.textContent = entrenos.length === 0
        ? "Todavía no hay entrenamientos."
        : `${entrenos.length} ${entrenos.length === 1 ? "entrenamiento guardado" : "entrenamientos guardados"}.`;

    if (entrenos.length === 0) {
        const vacio = document.createElement("div");
        vacio.className = "estado-vacio";

        const icono = document.createElement("span");
        icono.className = "estado-vacio-icono";
        icono.setAttribute("aria-hidden", "true");
        icono.textContent = "0";

        const titulo = document.createElement("h2");
        titulo.textContent = "Aún no hay sesiones";

        const texto = document.createElement("p");
        texto.textContent = "Cuando guardes tu primer entrenamiento aparecerá aquí.";

        vacio.append(icono, titulo, texto);
        lista.appendChild(vacio);
        return;
    }

    entrenos.forEach((entreno) => {
        lista.appendChild(crearTarjetaHistorial(entreno, datos.ejerciciosPropios, records));
    });
}

function compararEntrenosDescendente(a, b) {
    return b.fecha.localeCompare(a.fecha) || String(b.id).localeCompare(String(a.id));
}

function formatearSeries(series) {
    return series
        .map((serie) => {
            const marca = serie.tipo === "calentamiento" ? " (calent.)" : "";
            return `${formatearNumero(serie.peso, 1)}×${serie.reps}${marca}`;
        })
        .join(", ");
}

function generarIdEntreno() {
    if (globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    return `entreno-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function crearTarjetaHistorial(entreno, ejerciciosPropios, records) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-historial";

    const resumenEntreno = resumirEntreno(entreno);
    const recordsDelEntreno = records?.get(entreno.id) ?? new Set();

    const cabecera = document.createElement("header");
    cabecera.className = "historial-cabecera";

    const bloqueFecha = document.createElement("div");
    const fecha = document.createElement("h2");
    fecha.textContent = entreno.nombreDia
        ? `${formatearFecha(entreno.fecha)} · ${entreno.nombreDia}`
        : formatearFecha(entreno.fecha);

    const resumen = document.createElement("p");
    resumen.className = "historial-resumen";
    const textoRecords = recordsDelEntreno.size > 0
        ? ` · ${recordsDelEntreno.size} ${recordsDelEntreno.size === 1 ? "récord" : "récords"}`
        : "";
    const textoDuracion = resumenEntreno.duracionMin ? ` · ${resumenEntreno.duracionMin} min` : "";
    resumen.textContent = `${entreno.ejercicios.length} ${entreno.ejercicios.length === 1 ? "ejercicio" : "ejercicios"} · ${resumenEntreno.totalSeries} ${resumenEntreno.totalSeries === 1 ? "serie eficaz" : "series eficaces"} · ${formatearNumero(resumenEntreno.volumen, 0)} kg${textoDuracion}${textoRecords}`;

    bloqueFecha.append(fecha, resumen);
    cabecera.appendChild(bloqueFecha);

    const ejercicios = document.createElement("div");
    ejercicios.className = "historial-ejercicios";

    entreno.ejercicios.forEach((ejercicioEntreno) => {
        const ejercicio = obtenerEjercicio(ejercicioEntreno.ejercicioId, ejerciciosPropios);
        const nombre = ejercicio?.nombre ?? "Ejercicio eliminado";
        const grupo = ejercicio?.grupo ?? "Sin grupo";

        const fila = document.createElement("div");
        fila.className = "historial-ejercicio";

        const filaCabecera = document.createElement("div");
        filaCabecera.className = "historial-ejercicio-cabecera";

        const bloqueTitulo = document.createElement("div");
        bloqueTitulo.className = "historial-titulo-ejercicio";

        const titulo = document.createElement("h3");
        titulo.textContent = nombre;
        bloqueTitulo.appendChild(titulo);

        if (recordsDelEntreno.has(ejercicioEntreno.ejercicioId)) {
            const marcaRecord = document.createElement("span");
            marcaRecord.className = "etiqueta-pr";
            marcaRecord.textContent = "Récord";
            marcaRecord.setAttribute("aria-label", "Récord personal");
            marcaRecord.setAttribute("title", "Récord personal en este entrenamiento");
            bloqueTitulo.appendChild(marcaRecord);
        }

        const etiqueta = document.createElement("span");
        etiqueta.className = "etiqueta-grupo";
        etiqueta.textContent = grupo;

        filaCabecera.append(bloqueTitulo, etiqueta);

        const series = document.createElement("p");
        series.className = "historial-series";
        series.textContent = formatearSeries(ejercicioEntreno.series);

        const mejor = document.createElement("p");
        mejor.className = "historial-mejor";
        const mejorSerie = obtenerMejorSerie(ejercicioEntreno.series);

        if (mejorSerie) {
            const etiquetaMejor = document.createElement("span");
            etiquetaMejor.textContent = "Mejor: ";
            const valorMejor = document.createElement("strong");
            valorMejor.textContent = `${formatearNumero(mejorSerie.peso, 1)} kg × ${mejorSerie.reps}`;
            const estimado = document.createTextNode(
                ` · 1RM estimado ${formatearNumero(mejorSerie.rm, 1)} kg`
            );
            mejor.append(etiquetaMejor, valorMejor, estimado);
        } else {
            mejor.textContent = "Sin series efectivas válidas.";
        }

        fila.append(filaCabecera, series, mejor);
        ejercicios.appendChild(fila);
    });

    const acciones = document.createElement("div");
    acciones.className = "historial-acciones";

    const botonEditar = document.createElement("button");
    botonEditar.type = "button";
    botonEditar.className = "boton boton-secundario";
    botonEditar.dataset.accion = "editar-entreno";
    botonEditar.dataset.id = entreno.id;
    botonEditar.textContent = "Editar";

    const botonBorrar = document.createElement("button");
    botonBorrar.type = "button";
    botonBorrar.className = "boton boton-texto peligro";
    botonBorrar.dataset.accion = "borrar-entreno";
    botonBorrar.dataset.id = entreno.id;
    botonBorrar.textContent = "Borrar";

    acciones.append(botonEditar, botonBorrar);
    tarjeta.append(cabecera, ejercicios, acciones);

    return tarjeta;
}

function manejarClickHistorial(evento) {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) {
        return;
    }

    if (boton.dataset.accion === "editar-entreno") {
        editarEntrenamiento(boton.dataset.id);
    } else if (boton.dataset.accion === "borrar-entreno") {
        borrarEntrenamiento(boton.dataset.id);
    }
}

async function editarEntrenamiento(entrenoId) {
    const datos = cargarDatos();
    const entreno = datos.entrenos.find((item) => item.id === entrenoId);

    if (!entreno) {
        mostrarAviso("No se encontró el entrenamiento.", "error");
        return;
    }

    if (estado.ejercicios.length > 0 || estado.entrenoId) {
        const confirmado = await confirmarAccion({
            titulo: "Abrir otro entrenamiento",
            mensaje: "Se descartará el borrador actual. ¿Quieres continuar?",
            textoAceptar: "Abrir entrenamiento"
        });

        if (!confirmado) {
            return;
        }
    }

    terminarDescanso({ aviso: false });
    estado = {
        fecha: entreno.fecha,
        entrenoId: entreno.id,
        rutinaId: entreno.rutinaId ?? null,
        diaId: entreno.diaId ?? null,
        nombreDia: entreno.nombreDia ?? null,
        inicioEn: null,
        ejercicios: entreno.ejercicios.map((ejercicio) => ({
            ejercicioId: ejercicio.ejercicioId,
            series: ejercicio.series.map((serie) => ({
                peso: String(serie.peso).replace(".", ","),
                reps: String(serie.reps),
                completada: true,
                rpe: serie.rpe === undefined ? "" : String(serie.rpe).replace(".", ","),
                rir: serie.rir === undefined ? "" : String(serie.rir),
                tipo: serie.tipo === "calentamiento" ? "calentamiento" : "efectiva"
            })),
            descansoSeg: 90,
            nota: ejercicio.nota ?? "",
            superserie: null
        }))
    };

    autoguardarBorrador();
    renderizarEntrenar();
    navegar("entrenar");
    window.scrollTo({ top: 0, behavior: "smooth" });
    mostrarAviso("Entrenamiento cargado para editar.", "info");
}

async function borrarEntrenamiento(entrenoId) {
    const datos = cargarDatos();
    const entreno = datos.entrenos.find((item) => item.id === entrenoId);

    if (!entreno) {
        mostrarAviso("No se encontró el entrenamiento.", "error");
        return;
    }

    const confirmado = await confirmarAccion({
        titulo: "Borrar entrenamiento",
        mensaje: `Se borrará el entrenamiento del ${formatearFecha(entreno.fecha)}. Esta acción no se puede deshacer.`,
        textoAceptar: "Borrar entrenamiento"
    });

    if (!confirmado) {
        return;
    }

    const datosActualizados = cargarDatos();
    datosActualizados.entrenos = datosActualizados.entrenos.filter(
        (item) => item.id !== entrenoId
    );

    const borrabaEdicionActual = estado.entrenoId === entrenoId;

    if (borrabaEdicionActual) {
        datosActualizados.borrador = null;
    }

    if (!guardarDatos(datosActualizados)) {
        mostrarAviso("No se pudo borrar el entrenamiento.", "error");
        return;
    }

    if (borrabaEdicionActual) {
        estado = crearEstadoVacio();
        renderizarEntrenar();
    }

    renderizarHistorial();
    renderizarEntrenar();
    mostrarAviso("Entrenamiento borrado.", "exito");
}

// ---------------------------------------------------------------------------
// Rutina → sesión guiada y añadir ejercicios
// ---------------------------------------------------------------------------

function sesionActualTieneTrabajo() {
    return estado.ejercicios.length > 0 || Boolean(estado.entrenoId);
}

// Carga un día de rutina en la sesión guiada. Devuelve true si se preparó.
export async function iniciarSesionDesdeRutina(rutinaId, diaId) {
    const datos = cargarDatos();
    const rutina = (datos.rutinas ?? []).find((item) => item.id === rutinaId);
    const dia = rutina?.dias?.find((item) => item.id === diaId);

    if (!rutina || !dia) {
        mostrarAviso("No se encontró el día de rutina seleccionado.", "error");
        return false;
    }

    if (dia.ejercicios.length === 0) {
        mostrarAviso("Ese día de rutina todavía no tiene ejercicios. Añádelos en el editor de rutinas.", "aviso");
        return false;
    }

    const yaEsLaMisma = estado.rutinaId === rutinaId
        && estado.diaId === diaId
        && !estado.entrenoId
        && estado.ejercicios.length > 0;

    if (sesionActualTieneTrabajo() && !yaEsLaMisma) {
        const confirmado = await confirmarAccion({
            titulo: "Empezar sesión de rutina",
            mensaje: "Se reemplazará el borrador actual de la sesión por este día de rutina. ¿Quieres continuar?",
            textoAceptar: "Empezar sesión"
        });

        if (!confirmado) {
            return false;
        }
    }

    if (yaEsLaMisma) {
        renderizarEntrenar();
        return true;
    }

    terminarDescanso({ aviso: false });
    estado = {
        fecha: hoyLocal(),
        entrenoId: null,
        rutinaId: rutina.id,
        diaId: dia.id,
        nombreDia: dia.nombre,
        inicioEn: Date.now(),
        ejercicios: dia.ejercicios.map((item) => ({
            ejercicioId: item.ejercicioId,
            series: Array.from({ length: Math.max(1, item.series) }, crearSerieVacia),
            descansoSeg: Number.isInteger(item.descansoSeg) ? item.descansoSeg : (dia.descansoSeg ?? 90),
            nota: item.nota ?? "",
            superserie: item.superserie ?? null
        }))
    };

    autoguardarBorrador();
    renderizarEntrenar();
    return true;
}

// Añade un ejercicio al borrador actual (usado desde la biblioteca y el selector).
export function agregarEjercicioAlEntrenamiento(ejercicioId) {
    const datos = cargarDatos();
    const ejercicio = obtenerEjercicio(ejercicioId, datos.ejerciciosPropios);

    if (!ejercicio) {
        mostrarAviso("No se encontró el ejercicio seleccionado.", "error");
        return false;
    }

    if (estado.ejercicios.some((item) => item.ejercicioId === ejercicioId)) {
        mostrarAviso("Ese ejercicio ya está en el entrenamiento.", "aviso");
        return false;
    }

    if (estado.ejercicios.length === 0 && !estado.entrenoId) {
        estado.inicioEn = Date.now();
    }

    estado.ejercicios.push({
        ejercicioId: ejercicio.id,
        series: [crearSerieVacia()],
        descansoSeg: 90,
        nota: "",
        superserie: null
    });

    autoguardarBorrador();
    renderizarEntrenar();
    return true;
}

// ---------------------------------------------------------------------------
// Selector de ejercicios para la sesión
// ---------------------------------------------------------------------------

function abrirSelectorEjercicio() {
    const dialogo = document.getElementById("dialogo-ejercicio");
    const buscador = document.getElementById("buscador-ejercicio");

    if (!dialogo || !buscador) {
        return;
    }

    filtroGrupo = "Todos";
    busquedaSelector = "";
    buscador.value = "";
    renderizarFiltrosGrupo();
    renderizarSelectorEjercicios();
    dialogo.showModal();

    requestAnimationFrame(() => buscador.focus());
}

function manejarBusquedaSelector(evento) {
    busquedaSelector = evento.target.value;
    renderizarSelectorEjercicios();
}

function manejarFiltroGrupo(evento) {
    const boton = evento.target.closest("button[data-grupo]");
    if (!boton) {
        return;
    }

    filtroGrupo = boton.dataset.grupo;
    renderizarFiltrosGrupo();
    renderizarSelectorEjercicios();
}

function manejarSeleccionEjercicio(evento) {
    const boton = evento.target.closest("button[data-ejercicio-id]");
    if (!boton) {
        return;
    }

    if (agregarEjercicioAlEntrenamiento(boton.dataset.ejercicioId)) {
        document.getElementById("dialogo-ejercicio")?.close();
        enfocarCampo(estado.ejercicios.length - 1, 0, "peso");
    }
}

function renderizarFiltrosGrupo() {
    const contenedor = document.getElementById("filtros-grupo");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    ["Todos", ...GRUPOS].forEach((grupo) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "filtro-grupo";
        boton.dataset.grupo = grupo;
        boton.setAttribute("aria-pressed", String(filtroGrupo === grupo));
        boton.textContent = grupo;
        contenedor.appendChild(boton);
    });
}

function renderizarSelectorEjercicios() {
    const contenedor = document.getElementById("lista-selector-ejercicios");
    const contador = document.getElementById("contador-selector");

    if (!contenedor || !contador) {
        return;
    }

    const datos = cargarDatos();
    const termino = normalizarNombre(busquedaSelector);
    const ejercicios = obtenerTodosLosEjercicios(datos.ejerciciosPropios).filter((ejercicio) => {
        const coincideGrupo = filtroGrupo === "Todos" || ejercicio.grupo === filtroGrupo;
        const coincideNombre = termino === "" || normalizarNombre(ejercicio.nombre).includes(termino);
        return coincideGrupo && coincideNombre;
    });

    contenedor.replaceChildren();
    contador.textContent = `${ejercicios.length} ${ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`;

    if (ejercicios.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "No hay ejercicios que coincidan con la búsqueda.";
        contenedor.appendChild(vacio);
        return;
    }

    ejercicios.forEach((ejercicio) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "opcion-ejercicio";
        boton.dataset.ejercicioId = ejercicio.id;

        const texto = document.createElement("span");
        texto.className = "opcion-ejercicio-texto";

        const nombre = document.createElement("strong");
        nombre.textContent = ejercicio.nombre;

        const detalle = document.createElement("small");
        const partes = [ejercicio.grupo];
        if (ejercicio.equipamiento) partes.push(ejercicio.equipamiento);
        partes.push(ejercicio.rankeable ? "Puntúa en rangos" : "Solo registro");
        detalle.textContent = partes.join(" · ");

        texto.append(nombre, detalle);

        const mas = document.createElement("span");
        mas.className = "mas";
        mas.setAttribute("aria-hidden", "true");
        mas.textContent = "+";

        boton.append(texto, mas);
        contenedor.appendChild(boton);
    });
}
