// Interfaz de rutinas: listado, activación, duplicado, borrado, plantillas y
// editor completo de días y ejercicios. La lógica de validación vive en rutinas.js.
import { cargarDatos, guardarDatos } from "./almacen.js";
import { hoyLocal } from "./fechas.js";
import { GRUPOS, obtenerAlternativas, obtenerEjercicio, obtenerTodosLosEjercicios } from "./ejercicios.js";
import {
    PLANTILLAS,
    contarEjerciciosRutina,
    contarSeriesRutina,
    crearDiaVacio,
    crearEjercicioRutina,
    crearRutinaDesdePlantilla,
    crearRutinaVacia,
    duplicarRutina,
    obtenerPlantilla,
    obtenerSiguienteDia,
    validarRutina
} from "./rutinas.js";
import { iniciarSesionDesdeRutina } from "./entrenos.js";
import {
    confirmarAccion,
    convertirNumeroDecimal,
    crearBotonIcono,
    formatearNumero,
    mostrarAviso
} from "./ui.js";

const OBJETIVOS = Object.freeze({
    fuerza: "Fuerza",
    hipertrofia: "Hipertrofia",
    resistencia: "Resistencia",
    salud: "Salud general",
    "perdida-grasa": "Pérdida de grasa"
});

const NIVELES = Object.freeze({
    principiante: "Principiante",
    intermedio: "Intermedio",
    avanzado: "Avanzado"
});

const OPCIONES_OBJETIVO_RUTINA = Object.freeze([
    ["fuerza", "Fuerza"],
    ["hipertrofia", "Hipertrofia"],
    ["resistencia", "Resistencia"],
    ["salud", "Salud general"]
]);

const OPCIONES_NIVEL = Object.freeze([
    ["principiante", "Principiante"],
    ["intermedio", "Intermedio"],
    ["avanzado", "Avanzado"]
]);

const ICONOS = Object.freeze({
    subir: "M12 19V5M6 11l6-6 6 6",
    bajar: "M12 5v14M6 13l6 6 6-6",
    borrar: "M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"
});

let inicializado = false;
let navegar = () => {};
let rutinaEnEdicion = null;
let diaActivoId = null;
let itemSustitucionId = null;
let editorSucio = false;
let esRutinaNueva = false;

export function inicializarRutinasUI({ irAPestana = () => {} } = {}) {
    if (inicializado) {
        return;
    }

    const lista = document.getElementById("lista-rutinas");
    const dialogoEditor = document.getElementById("dialogo-rutina");
    const dialogoPlantillas = document.getElementById("dialogo-plantillas");

    if (!lista || !dialogoEditor || !dialogoPlantillas) {
        return;
    }

    navegar = irAPestana;

    document.getElementById("btn-nueva-rutina")?.addEventListener("click", () => {
        abrirEditorRutina(crearRutinaVacia(), { nueva: true });
    });

    document.getElementById("btn-abrir-plantillas")?.addEventListener("click", () => {
        renderizarPlantillas();
        dialogoPlantillas.showModal();
    });

    document.getElementById("btn-cerrar-plantillas")?.addEventListener("click", () => {
        dialogoPlantillas.close();
    });

    document.getElementById("lista-plantillas")?.addEventListener("click", manejarClickPlantillas);
    lista.addEventListener("click", manejarClickRutinas);

    const contenidoEditor = document.getElementById("contenido-editor-rutina");
    contenidoEditor.addEventListener("click", manejarClickEditor);
    contenidoEditor.addEventListener("input", manejarEntradaEditor);
    contenidoEditor.addEventListener("change", manejarCambioEditor);

    document.getElementById("btn-cerrar-editor-rutina")?.addEventListener("click", () => {
        cerrarEditorRutina();
    });

    dialogoEditor.addEventListener("cancel", (evento) => {
        evento.preventDefault();
        cerrarEditorRutina();
    });

    inicializado = true;
    renderizarRutinas();
}

export function renderizarRutinas() {
    const lista = document.getElementById("lista-rutinas");
    if (!lista) {
        return;
    }

    const datos = cargarDatos();
    const rutinas = datos.rutinas ?? [];

    lista.replaceChildren();

    if (rutinas.length === 0) {
        const vacio = document.createElement("div");
        vacio.className = "estado-vacio estado-vacio-compacto";

        const titulo = document.createElement("h3");
        titulo.textContent = "Aún no tienes rutinas";

        const texto = document.createElement("p");
        texto.textContent = "Crea una rutina desde cero o usa una plantilla (Full Body, Upper/Lower, Push/Pull/Legs o Torso/Pierna).";

        vacio.append(titulo, texto);
        lista.appendChild(vacio);
        return;
    }

    rutinas.forEach((rutina) => {
        lista.appendChild(crearTarjetaRutina(rutina, datos));
    });
}

function crearTarjetaRutina(rutina, datos) {
    const tarjeta = document.createElement("article");
    const activa = datos.rutinaActivaId === rutina.id;
    tarjeta.className = activa ? "tarjeta-rutina activa" : "tarjeta-rutina";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-rutina";

    const bloqueTitulo = document.createElement("div");
    const titulo = document.createElement("h3");
    titulo.textContent = rutina.nombre;

    const meta = document.createElement("p");
    meta.className = "meta-rutina";
    const totalEjercicios = contarEjerciciosRutina(rutina);
    meta.textContent = [
        `${rutina.dias.length} ${rutina.dias.length === 1 ? "día" : "días"}`,
        `${totalEjercicios} ${totalEjercicios === 1 ? "ejercicio" : "ejercicios"}`,
        `${contarSeriesRutina(rutina)} series`,
        OBJETIVOS[rutina.objetivo] ?? rutina.objetivo,
        NIVELES[rutina.nivel] ?? rutina.nivel
    ].filter(Boolean).join(" · ");
    bloqueTitulo.append(titulo, meta);
    cabecera.appendChild(bloqueTitulo);

    if (activa) {
        const insignia = document.createElement("span");
        insignia.className = "etiqueta-rutina-activa";
        insignia.textContent = "Activa";
        cabecera.appendChild(insignia);
    }

    tarjeta.appendChild(cabecera);

    if (rutina.descripcion) {
        const descripcion = document.createElement("p");
        descripcion.className = "descripcion-rutina";
        descripcion.textContent = rutina.descripcion;
        tarjeta.appendChild(descripcion);
    }

    const siguiente = obtenerSiguienteDia(rutina, datos.entrenos);
    const programacion = document.createElement("p");
    programacion.className = "programacion-rutina";

    if (siguiente?.dia) {
        const prefijo = siguiente.completadoHoy ? "Sesión de hoy completada · Siguiente" : "Próximo día";
        programacion.textContent = `${prefijo}: ${siguiente.dia.nombre} (${siguiente.dia.ejercicios.length} ${siguiente.dia.ejercicios.length === 1 ? "ejercicio" : "ejercicios"})`;
    } else {
        programacion.textContent = "Sin días configurados";
    }

    tarjeta.appendChild(programacion);

    const acciones = document.createElement("div");
    acciones.className = "acciones-rutina";

    const botonIniciar = document.createElement("button");
    botonIniciar.type = "button";
    botonIniciar.className = "boton boton-primario boton-pequeno";
    botonIniciar.dataset.accion = "iniciar";
    botonIniciar.dataset.id = rutina.id;
    botonIniciar.textContent = "Iniciar sesión";
    botonIniciar.disabled = !siguiente?.dia || siguiente.dia.ejercicios.length === 0;
    if (botonIniciar.disabled) {
        botonIniciar.title = "Añade ejercicios a la rutina para poder iniciar una sesión";
    }

    const botonEditar = document.createElement("button");
    botonEditar.type = "button";
    botonEditar.className = "boton boton-secundario boton-pequeno";
    botonEditar.dataset.accion = "editar";
    botonEditar.dataset.id = rutina.id;
    botonEditar.textContent = "Editar";

    const botonDuplicar = document.createElement("button");
    botonDuplicar.type = "button";
    botonDuplicar.className = "boton boton-secundario boton-pequeno";
    botonDuplicar.dataset.accion = "duplicar";
    botonDuplicar.dataset.id = rutina.id;
    botonDuplicar.textContent = "Duplicar";

    const botonActivar = document.createElement("button");
    botonActivar.type = "button";
    botonActivar.className = "boton boton-texto boton-pequeno";
    botonActivar.dataset.accion = activa ? "desactivar" : "activar";
    botonActivar.dataset.id = rutina.id;
    botonActivar.textContent = activa ? "Desactivar" : "Activar";

    const botonBorrar = document.createElement("button");
    botonBorrar.type = "button";
    botonBorrar.className = "boton boton-texto peligro boton-pequeno";
    botonBorrar.dataset.accion = "borrar";
    botonBorrar.dataset.id = rutina.id;
    botonBorrar.textContent = "Borrar";

    acciones.append(botonIniciar, botonEditar, botonDuplicar, botonActivar, botonBorrar);
    tarjeta.appendChild(acciones);

    return tarjeta;
}

async function manejarClickRutinas(evento) {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) {
        return;
    }

    const rutinaId = boton.dataset.id;
    const datos = cargarDatos();
    const rutina = (datos.rutinas ?? []).find((item) => item.id === rutinaId);

    if (!rutina) {
        mostrarAviso("No se encontró la rutina seleccionada.", "error");
        renderizarRutinas();
        return;
    }

    const accion = boton.dataset.accion;

    if (accion === "iniciar") {
        const siguiente = obtenerSiguienteDia(rutina, datos.entrenos);
        if (!siguiente?.dia || siguiente.dia.ejercicios.length === 0) {
            mostrarAviso("Ese día no tiene ejercicios. Edita la rutina para añadirlos.", "aviso");
            return;
        }

        boton.disabled = true;
        const preparada = await iniciarSesionDesdeRutina(rutina.id, siguiente.dia.id);
        boton.disabled = false;

        if (preparada) {
            navegar("entrenar");
        }
        return;
    }

    if (accion === "editar") {
        abrirEditorRutina(clonarRutina(rutina), { nueva: false });
        return;
    }

    if (accion === "duplicar") {
        const copia = duplicarRutina(rutina);
        if (!copia) {
            mostrarAviso("No se pudo duplicar la rutina.", "error");
            return;
        }

        datos.rutinas.push(copia);
        if (!guardarDatos(datos)) {
            mostrarAviso("No se pudo guardar la copia de la rutina.", "error");
            return;
        }

        renderizarRutinas();
        mostrarAviso(`Rutina duplicada como "${copia.nombre}".`, "exito");
        return;
    }

    if (accion === "activar") {
        datos.rutinaActivaId = rutina.id;
        if (!guardarDatos(datos)) {
            mostrarAviso("No se pudo activar la rutina.", "error");
            return;
        }
        renderizarRutinas();
        mostrarAviso(`Rutina "${rutina.nombre}" activada. Aparecerá en Inicio.`, "exito");
        return;
    }

    if (accion === "desactivar") {
        datos.rutinaActivaId = null;
        if (!guardarDatos(datos)) {
            mostrarAviso("No se pudo desactivar la rutina.", "error");
            return;
        }
        renderizarRutinas();
        mostrarAviso("Rutina desactivada.", "exito");
        return;
    }

    if (accion === "borrar") {
        await borrarRutina(rutina);
    }
}

async function borrarRutina(rutina) {
    const confirmado = await confirmarAccion({
        titulo: "Borrar rutina",
        mensaje: `Se eliminará "${rutina.nombre}". Los entrenamientos ya guardados no se borrarán.`,
        textoAceptar: "Borrar rutina"
    });

    if (!confirmado) {
        return;
    }

    const datos = cargarDatos();
    datos.rutinas = datos.rutinas.filter((item) => item.id !== rutina.id);
    if (datos.rutinaActivaId === rutina.id) {
        datos.rutinaActivaId = null;
    }

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo borrar la rutina.", "error");
        return;
    }

    if (rutinaEnEdicion?.id === rutina.id) {
        cerrarEditorRutina({ forzar: true });
    }

    renderizarRutinas();
    mostrarAviso("Rutina borrada.", "exito");
}

// ---------------------------------------------------------------------------
// Plantillas
// ---------------------------------------------------------------------------

function renderizarPlantillas() {
    const contenedor = document.getElementById("lista-plantillas");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    PLANTILLAS.forEach((plantilla) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-plantilla";

        const titulo = document.createElement("h3");
        titulo.textContent = plantilla.nombre;

        const descripcion = document.createElement("p");
        descripcion.className = "texto-secundario";
        descripcion.textContent = plantilla.descripcion;

        const meta = document.createElement("p");
        meta.className = "meta-plantilla";
        meta.textContent = `${plantilla.dias} ${plantilla.dias === 1 ? "día" : "días"} · ${plantilla.ejercicios} ejercicios · ${NIVELES[plantilla.nivel] ?? plantilla.nivel} · ${OBJETIVOS[plantilla.objetivo] ?? plantilla.objetivo}`;

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-primario boton-pequeno boton-ancho";
        boton.dataset.plantilla = plantilla.clave;
        boton.textContent = "Usar plantilla";

        tarjeta.append(titulo, descripcion, meta, boton);
        contenedor.appendChild(tarjeta);
    });
}

function manejarClickPlantillas(evento) {
    const boton = evento.target.closest("button[data-plantilla]");
    if (!boton) {
        return;
    }

    const plantilla = obtenerPlantilla(boton.dataset.plantilla);
    const rutina = crearRutinaDesdePlantilla(boton.dataset.plantilla);

    if (!plantilla || !rutina) {
        mostrarAviso("No se pudo cargar la plantilla.", "error");
        return;
    }

    const datos = cargarDatos();
    datos.rutinas.push(rutina);
    if (!datos.rutinaActivaId) {
        datos.rutinaActivaId = rutina.id;
    }

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar la rutina desde la plantilla.", "error");
        return;
    }

    document.getElementById("dialogo-plantillas")?.close();
    renderizarRutinas();
    mostrarAviso(`Rutina "${plantilla.nombre}" creada. Puedes editarla y guardar cambios.`, "exito");
    abrirEditorRutina(clonarRutina(rutina), { nueva: false });
}

// ---------------------------------------------------------------------------
// Editor de rutina
// ---------------------------------------------------------------------------

function clonarRutina(rutina) {
    return JSON.parse(JSON.stringify(rutina));
}

function abrirEditorRutina(rutina, { nueva = false } = {}) {
    const dialogo = document.getElementById("dialogo-rutina");
    if (!dialogo || !rutina) {
        return;
    }

    rutinaEnEdicion = clonarRutina(rutina);
    diaActivoId = rutinaEnEdicion.dias?.[0]?.id ?? null;
    itemSustitucionId = null;
    editorSucio = false;
    esRutinaNueva = nueva;

    const titulo = document.getElementById("titulo-editor-rutina");
    if (titulo) {
        titulo.textContent = nueva ? "Nueva rutina" : "Editar rutina";
    }

    renderizarEditorRutina();

    if (!dialogo.open) {
        dialogo.showModal();
    }

    requestAnimationFrame(() => {
        document.getElementById("editor-rutina-nombre")?.focus();
    });
}

async function cerrarEditorRutina({ forzar = false } = {}) {
    if (!rutinaEnEdicion) {
        return true;
    }

    if (editorSucio && !forzar) {
        const confirmado = await confirmarAccion({
            titulo: "Cerrar editor de rutina",
            mensaje: "Se perderán los cambios no guardados de esta rutina.",
            textoAceptar: "Descartar cambios"
        });

        if (!confirmado) {
            return false;
        }
    }

    document.getElementById("dialogo-rutina")?.close();
    rutinaEnEdicion = null;
    diaActivoId = null;
    itemSustitucionId = null;
    editorSucio = false;
    return true;
}

function diaActivo() {
    if (!rutinaEnEdicion) {
        return null;
    }

    let dia = rutinaEnEdicion.dias.find((item) => item.id === diaActivoId) ?? null;
    if (!dia) {
        dia = rutinaEnEdicion.dias[0] ?? null;
        diaActivoId = dia?.id ?? null;
    }
    return dia;
}

function renderizarEditorRutina() {
    const contenido = document.getElementById("contenido-editor-rutina");
    if (!contenido || !rutinaEnEdicion) {
        return;
    }

    const scrollPrevio = contenido.scrollTop;
    const datos = cargarDatos();
    const ejerciciosTodos = obtenerTodosLosEjercicios(datos.ejerciciosPropios);
    const dia = diaActivo();

    contenido.replaceChildren();

    contenido.appendChild(crearSeccionDatosRutina());
    contenido.appendChild(crearSeccionDias(ejerciciosTodos));

    if (dia) {
        contenido.appendChild(crearSeccionDiaActivo(dia, ejerciciosTodos, datos));
    }

    const pie = document.createElement("div");
    pie.className = "acciones-editor-rutina";

    const botonGuardar = document.createElement("button");
    botonGuardar.type = "button";
    botonGuardar.className = "boton boton-primario";
    botonGuardar.dataset.accionEditor = "guardar-rutina";
    botonGuardar.textContent = "Guardar rutina";

    const botonCancelar = document.createElement("button");
    botonCancelar.type = "button";
    botonCancelar.className = "boton boton-secundario";
    botonCancelar.dataset.accionEditor = "cancelar-editor";
    botonCancelar.textContent = "Cancelar";

    pie.append(botonGuardar, botonCancelar);
    contenido.appendChild(pie);

    contenido.scrollTop = scrollPrevio;
}

function crearSeccionDatosRutina() {
    const seccion = document.createElement("section");
    seccion.className = "bloque-editor-rutina";

    const titulo = document.createElement("h3");
    titulo.className = "subtitulo-bloque";
    titulo.textContent = "Datos de la rutina";
    seccion.appendChild(titulo);

    const campoNombre = crearCampoEditor({
        id: "editor-rutina-nombre",
        etiqueta: "Nombre",
        valor: rutinaEnEdicion.nombre ?? "",
        maxLength: 60,
        atributos: { "data-campo-rutina": "nombre", autocomplete: "off" }
    });
    seccion.appendChild(campoNombre);

    const campoDescripcion = document.createElement("div");
    campoDescripcion.className = "campo";
    const labelDescripcion = document.createElement("label");
    labelDescripcion.htmlFor = "editor-rutina-descripcion";
    labelDescripcion.textContent = "Descripción (opcional)";
    const textarea = document.createElement("textarea");
    textarea.id = "editor-rutina-descripcion";
    textarea.rows = 2;
    textarea.maxLength = 400;
    textarea.value = rutinaEnEdicion.descripcion ?? "";
    textarea.dataset.campoRutina = "descripcion";
    campoDescripcion.append(labelDescripcion, textarea);
    seccion.appendChild(campoDescripcion);

    const fila = document.createElement("div");
    fila.className = "cuadricula-campos";

    fila.appendChild(crearSelectEditor({
        id: "editor-rutina-objetivo",
        etiqueta: "Objetivo",
        valor: rutinaEnEdicion.objetivo ?? "fuerza",
        opciones: OPCIONES_OBJETIVO_RUTINA,
        atributos: { "data-campo-rutina": "objetivo" }
    }));

    fila.appendChild(crearSelectEditor({
        id: "editor-rutina-nivel",
        etiqueta: "Nivel",
        valor: rutinaEnEdicion.nivel ?? "intermedio",
        opciones: OPCIONES_NIVEL,
        atributos: { "data-campo-rutina": "nivel" }
    }));

    seccion.appendChild(fila);
    return seccion;
}

function crearSeccionDias(ejerciciosTodos) {
    const seccion = document.createElement("section");
    seccion.className = "bloque-editor-rutina";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-bloque-editor";

    const titulo = document.createElement("h3");
    titulo.className = "subtitulo-bloque";
    titulo.textContent = "Días de la rutina";

    const botonAgregar = document.createElement("button");
    botonAgregar.type = "button";
    botonAgregar.className = "boton boton-secundario boton-pequeno";
    botonAgregar.dataset.accionEditor = "agregar-dia";
    botonAgregar.textContent = "+ Añadir día";

    cabecera.append(titulo, botonAgregar);
    seccion.appendChild(cabecera);

    const lista = document.createElement("div");
    lista.className = "editor-dias";

    rutinaEnEdicion.dias.forEach((dia, indice) => {
        const fila = document.createElement("div");
        const activo = dia.id === diaActivoId;
        fila.className = activo ? "editor-dia-fila activa" : "editor-dia-fila";

        const botonSeleccion = document.createElement("button");
        botonSeleccion.type = "button";
        botonSeleccion.className = "editor-dia-seleccion";
        botonSeleccion.dataset.accionEditor = "seleccionar-dia";
        botonSeleccion.dataset.diaId = dia.id;
        botonSeleccion.setAttribute("aria-pressed", String(activo));
        const nombreDia = String(dia.nombre ?? "").trim() || `Día ${indice + 1}`;
        const totalEjercicios = dia.ejercicios.length;
        botonSeleccion.textContent = `${indice + 1}. ${nombreDia} · ${totalEjercicios} ${totalEjercicios === 1 ? "ejercicio" : "ejercicios"}`;

        const acciones = document.createElement("div");
        acciones.className = "editor-dia-acciones";

        const botonSubir = crearBotonIcono({
            etiqueta: `Subir ${nombreDia}`,
            ruta: ICONOS.subir,
            deshabilitado: indice === 0
        });
        botonSubir.dataset.accionEditor = "subir-dia";
        botonSubir.dataset.diaId = dia.id;

        const botonBajar = crearBotonIcono({
            etiqueta: `Bajar ${nombreDia}`,
            ruta: ICONOS.bajar,
            deshabilitado: indice === rutinaEnEdicion.dias.length - 1
        });
        botonBajar.dataset.accionEditor = "bajar-dia";
        botonBajar.dataset.diaId = dia.id;

        const botonBorrar = crearBotonIcono({
            etiqueta: `Borrar ${nombreDia}`,
            ruta: ICONOS.borrar,
            peligro: true,
            deshabilitado: rutinaEnEdicion.dias.length <= 1
        });
        botonBorrar.dataset.accionEditor = "borrar-dia";
        botonBorrar.dataset.diaId = dia.id;

        acciones.append(botonSubir, botonBajar, botonBorrar);
        fila.append(botonSeleccion, acciones);
        lista.appendChild(fila);
    });

    seccion.appendChild(lista);
    return seccion;
}

function crearSeccionDiaActivo(dia, ejerciciosTodos, datos) {
    const seccion = document.createElement("section");
    seccion.className = "bloque-editor-rutina bloque-dia-activo";

    const titulo = document.createElement("h3");
    titulo.className = "subtitulo-bloque";
    titulo.textContent = "Día seleccionado";
    seccion.appendChild(titulo);

    const filaDia = document.createElement("div");
    filaDia.className = "cuadricula-campos cuadricula-editor-dia";

    filaDia.appendChild(crearCampoEditor({
        id: "editor-dia-nombre",
        etiqueta: "Nombre del día",
        valor: dia.nombre ?? "",
        maxLength: 50,
        atributos: {
            "data-campo-dia": "nombre",
            "data-dia-id": dia.id,
            autocomplete: "off"
        }
    }));

    filaDia.appendChild(crearCampoEditor({
        id: "editor-dia-descanso",
        etiqueta: "Descanso por defecto (s)",
        valor: String(dia.descansoSeg ?? 90),
        inputMode: "numeric",
        atributos: {
            "data-campo-dia": "descansoSeg",
            "data-dia-id": dia.id,
            autocomplete: "off"
        }
    }));

    seccion.appendChild(filaDia);

    const listaEjercicios = document.createElement("div");
    listaEjercicios.className = "editor-ejercicios";

    if (dia.ejercicios.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Este día no tiene ejercicios. Añade al menos uno para poder guardar la rutina.";
        listaEjercicios.appendChild(vacio);
    } else {
        dia.ejercicios.forEach((item, indice) => {
            listaEjercicios.appendChild(crearTarjetaEjercicioEditor(item, indice, dia, ejerciciosTodos, datos));
        });
    }

    seccion.appendChild(listaEjercicios);
    seccion.appendChild(crearBloqueAgregarEjercicio(dia, ejerciciosTodos));
    return seccion;
}

function crearTarjetaEjercicioEditor(item, indice, dia, ejerciciosTodos, datos) {
    const ejercicio = obtenerEjercicio(item.ejercicioId, datos.ejerciciosPropios);
    const nombre = ejercicio?.nombre ?? "Ejercicio eliminado";

    const tarjeta = document.createElement("article");
    tarjeta.className = "editor-ejercicio";
    tarjeta.dataset.itemId = item.id;

    const cabecera = document.createElement("div");
    cabecera.className = "editor-ejercicio-cabecera";

    const bloqueTitulo = document.createElement("div");
    const titulo = document.createElement("h4");
    titulo.textContent = `${indice + 1}. ${nombre}`;
    if (!ejercicio) {
        titulo.classList.add("texto-error");
    }

    const meta = document.createElement("p");
    meta.className = "meta-editor-ejercicio";
    meta.textContent = ejercicio
        ? [ejercicio.grupo, ejercicio.equipamiento, ejercicio.rankeable ? "Puntúa" : "No puntúa"].filter(Boolean).join(" · ")
        : "Ya no existe en la biblioteca: sustitúyelo o quítalo.";

    bloqueTitulo.append(titulo, meta);

    const acciones = document.createElement("div");
    acciones.className = "editor-ejercicio-acciones";

    const botonSubir = crearBotonIcono({
        etiqueta: `Subir ${nombre}`,
        ruta: ICONOS.subir,
        deshabilitado: indice === 0
    });
    botonSubir.dataset.accionEditor = "subir-ejercicio";
    botonSubir.dataset.itemId = item.id;

    const botonBajar = crearBotonIcono({
        etiqueta: `Bajar ${nombre}`,
        ruta: ICONOS.bajar,
        deshabilitado: indice === dia.ejercicios.length - 1
    });
    botonBajar.dataset.accionEditor = "bajar-ejercicio";
    botonBajar.dataset.itemId = item.id;

    const botonSustituir = document.createElement("button");
    botonSustituir.type = "button";
    botonSustituir.className = "boton boton-secundario boton-pequeno";
    botonSustituir.dataset.accionEditor = "sustituir-ejercicio";
    botonSustituir.dataset.itemId = item.id;
    botonSustituir.textContent = "Sustituir";

    const botonQuitar = crearBotonIcono({
        etiqueta: `Quitar ${nombre} del día`,
        ruta: ICONOS.borrar,
        peligro: true
    });
    botonQuitar.dataset.accionEditor = "quitar-ejercicio";
    botonQuitar.dataset.itemId = item.id;

    acciones.append(botonSubir, botonBajar, botonSustituir, botonQuitar);
    cabecera.append(bloqueTitulo, acciones);
    tarjeta.appendChild(cabecera);

    const campos = document.createElement("div");
    campos.className = "campos-editor-ejercicio";

    campos.append(
        crearCampoCompacto("Series", "series", item.series, { inputMode: "numeric" }),
        crearCampoCompacto("Reps mín.", "repsMin", item.repsMin, { inputMode: "numeric" }),
        crearCampoCompacto("Reps máx.", "repsMax", item.repsMax, { inputMode: "numeric" }),
        crearCampoCompacto("Peso inicial (kg)", "pesoInicial", item.pesoInicial ?? "", { inputMode: "decimal", placeholder: "Opcional" }),
        crearCampoCompacto("Incremento (kg)", "incremento", item.incremento ?? "", { inputMode: "decimal", placeholder: "Opcional" }),
        crearCampoCompacto("Descanso (s)", "descansoSeg", item.descansoSeg ?? 90, { inputMode: "numeric" })
    );

    campos.querySelectorAll("input").forEach((input) => {
        input.dataset.campoEjercicio = input.dataset.campo;
        delete input.dataset.campo;
        input.dataset.itemId = item.id;
        input.dataset.diaId = dia.id;
        input.id = `editor-${item.id}-${input.dataset.campoEjercicio}`;
    });

    tarjeta.appendChild(campos);

    const filaExtra = document.createElement("div");
    filaExtra.className = "cuadricula-campos";

    filaExtra.appendChild(crearCampoEditor({
        id: `editor-${item.id}-nota`,
        etiqueta: "Nota",
        valor: item.nota ?? "",
        maxLength: 240,
        placeholder: "Ejemplo: banca con pausa",
        atributos: {
            "data-campo-ejercicio": "nota",
            "data-item-id": item.id,
            "data-dia-id": dia.id,
            autocomplete: "off"
        }
    }));

    filaExtra.appendChild(crearCampoEditor({
        id: `editor-${item.id}-superserie`,
        etiqueta: "Superserie (opcional)",
        valor: item.superserie ?? "",
        maxLength: 30,
        placeholder: "Ejemplo: A",
        atributos: {
            "data-campo-ejercicio": "superserie",
            "data-item-id": item.id,
            "data-dia-id": dia.id,
            autocomplete: "off"
        }
    }));

    tarjeta.appendChild(filaExtra);

    if (itemSustitucionId === item.id) {
        tarjeta.appendChild(crearPanelSustitucion(item, dia, ejerciciosTodos, datos));
    }

    return tarjeta;
}

function crearPanelSustitucion(item, dia, ejerciciosTodos, datos) {
    const panel = document.createElement("section");
    panel.className = "panel-sustitucion";

    const titulo = document.createElement("h4");
    titulo.textContent = "Elegir sustituto";
    panel.appendChild(titulo);

    const usados = new Set(dia.ejercicios.map((ejercicio) => ejercicio.ejercicioId));
    const alternativas = ejerciciosTodos.length > 0
        ? obtenerAlternativasCompatibles(item.ejercicioId, datos.ejerciciosPropios, usados)
        : [];

    if (alternativas.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "No hay alternativas compatibles disponibles en este día.";
        panel.appendChild(vacio);
    } else {
        const lista = document.createElement("div");
        lista.className = "lista-alternativas-sustitucion";

        alternativas.forEach((alternativa) => {
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = "boton boton-secundario boton-pequeno";
            boton.dataset.accionEditor = "aplicar-sustitucion";
            boton.dataset.itemId = item.id;
            boton.dataset.ejercicioId = alternativa.id;
            boton.textContent = `${alternativa.nombre} · ${alternativa.grupo}`;
            lista.appendChild(boton);
        });

        panel.appendChild(lista);
    }

    const botonCancelar = document.createElement("button");
    botonCancelar.type = "button";
    botonCancelar.className = "boton boton-texto boton-pequeno";
    botonCancelar.dataset.accionEditor = "cancelar-sustitucion";
    botonCancelar.dataset.itemId = item.id;
    botonCancelar.textContent = "Cancelar sustitución";
    panel.appendChild(botonCancelar);

    return panel;
}

function obtenerAlternativasCompatibles(ejercicioId, ejerciciosPropios, usados) {
    return obtenerAlternativas(ejercicioId, ejerciciosPropios, 8)
        .filter((alternativa) => !usados.has(alternativa.id))
        .slice(0, 6);
}

function crearBloqueAgregarEjercicio(dia, ejerciciosTodos) {
    const bloque = document.createElement("div");
    bloque.className = "bloque-agregar-ejercicio-editor";

    const usados = new Set(dia.ejercicios.map((item) => item.ejercicioId));
    const disponibles = ejerciciosTodos.filter((ejercicio) => !usados.has(ejercicio.id));

    if (disponibles.length === 0) {
        const texto = document.createElement("p");
        texto.className = "texto-vacio";
        texto.textContent = "Todos los ejercicios disponibles ya están en este día.";
        bloque.appendChild(texto);
        return bloque;
    }

    const campo = document.createElement("div");
    campo.className = "campo";
    const label = document.createElement("label");
    label.htmlFor = "editor-selector-ejercicio";
    label.textContent = "Añadir ejercicio";

    const select = document.createElement("select");
    select.id = "editor-selector-ejercicio";

    const opcionInicial = document.createElement("option");
    opcionInicial.value = "";
    opcionInicial.textContent = "Selecciona un ejercicio";
    select.appendChild(opcionInicial);

    GRUPOS.forEach((grupo) => {
        const delGrupo = disponibles
            .filter((ejercicio) => ejercicio.grupo === grupo)
            .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        if (delGrupo.length === 0) {
            return;
        }

        const optgroup = document.createElement("optgroup");
        optgroup.label = grupo;
        delGrupo.forEach((ejercicio) => {
            const opcion = document.createElement("option");
            opcion.value = ejercicio.id;
            opcion.textContent = ejercicio.rankeable ? ejercicio.nombre : `${ejercicio.nombre} · No puntúa`;
            optgroup.appendChild(opcion);
        });
        select.appendChild(optgroup);
    });

    campo.append(label, select);
    bloque.appendChild(campo);

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-secundario boton-ancho";
    boton.dataset.accionEditor = "agregar-ejercicio";
    boton.textContent = "Añadir al día";
    bloque.appendChild(boton);

    return bloque;
}

function crearCampoEditor({ id, etiqueta, valor, maxLength = null, placeholder = "", inputMode = null, atributos = {} }) {
    const campo = document.createElement("div");
    campo.className = "campo";

    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = etiqueta;

    const input = document.createElement("input");
    input.type = "text";
    input.id = id;
    input.autocomplete = "off";
    input.value = String(valor ?? "");
    if (maxLength !== null) input.maxLength = maxLength;
    if (placeholder) input.placeholder = placeholder;
    if (inputMode) input.inputMode = inputMode;

    Object.entries(atributos).forEach(([clave, dato]) => {
        if (clave === "autocomplete") {
            input.autocomplete = dato;
        } else {
            input.setAttribute(clave, String(dato));
        }
    });

    campo.append(label, input);
    return campo;
}

function crearCampoCompacto(etiqueta, campoClave, valor, opciones = {}) {
    const campo = document.createElement("label");
    campo.className = "campo-serie";

    const texto = document.createElement("span");
    texto.textContent = etiqueta;

    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.value = String(valor ?? "");
    input.dataset.campo = campoClave;
    input.inputMode = opciones.inputMode ?? "text";
    if (opciones.placeholder) {
        input.placeholder = opciones.placeholder;
    }

    campo.append(texto, input);
    return campo;
}

function crearSelectEditor({ id, etiqueta, valor, opciones, atributos = {} }) {
    const campo = document.createElement("div");
    campo.className = "campo";

    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = etiqueta;

    const select = document.createElement("select");
    select.id = id;

    opciones.forEach(([clave, texto]) => {
        const opcion = document.createElement("option");
        opcion.value = clave;
        opcion.textContent = texto;
        select.appendChild(opcion);
    });

    select.value = opciones.some(([clave]) => clave === valor) ? valor : opciones[0][0];

    Object.entries(atributos).forEach(([clave, dato]) => {
        select.setAttribute(clave, String(dato));
    });

    campo.append(label, select);
    return campo;
}

function buscarDiaPorId(diaId) {
    return rutinaEnEdicion?.dias.find((item) => item.id === diaId) ?? null;
}

function buscarItemEnDia(dia, itemId) {
    return dia?.ejercicios.find((item) => item.id === itemId) ?? null;
}

function manejarEntradaEditor(evento) {
    if (!rutinaEnEdicion) {
        return;
    }

    const elemento = evento.target;
    if (!(elemento instanceof HTMLInputElement || elemento instanceof HTMLTextAreaElement || elemento instanceof HTMLSelectElement)) {
        return;
    }

    if (elemento.dataset.campoRutina) {
        rutinaEnEdicion[elemento.dataset.campoRutina] = elemento.value;
        editorSucio = true;
        return;
    }

    if (elemento.dataset.campoDia) {
        const dia = buscarDiaPorId(elemento.dataset.diaId);
        if (!dia) {
            return;
        }
        dia[elemento.dataset.campoDia] = elemento.value;
        editorSucio = true;
        return;
    }

    if (elemento.dataset.campoEjercicio) {
        const dia = buscarDiaPorId(elemento.dataset.diaId);
        const item = buscarItemEnDia(dia, elemento.dataset.itemId);
        if (!item) {
            return;
        }
        item[elemento.dataset.campoEjercicio] = elemento.value;
        editorSucio = true;
    }
}

function manejarCambioEditor(evento) {
    if (!rutinaEnEdicion) {
        return;
    }

    const elemento = evento.target;

    if (elemento.dataset.campoDia === "nombre") {
        const dia = buscarDiaPorId(elemento.dataset.diaId);
        if (!dia) {
            return;
        }
        const indice = rutinaEnEdicion.dias.findIndex((item) => item.id === dia.id);
        const boton = document.querySelector(
            `#contenido-editor-rutina button[data-accion-editor="seleccionar-dia"][data-dia-id="${dia.id}"]`
        );
        if (boton) {
            const nombreDia = String(dia.nombre ?? "").trim() || `Día ${indice + 1}`;
            boton.textContent = `${indice + 1}. ${nombreDia} · ${dia.ejercicios.length} ${dia.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`;
        }
    }
}

function manejarClickEditor(evento) {
    const boton = evento.target.closest("button[data-accion-editor]");
    if (!boton || !rutinaEnEdicion) {
        return;
    }

    const accion = boton.dataset.accionEditor;
    const dia = diaActivo();

    if (accion === "guardar-rutina") {
        guardarRutinaDesdeEditor();
        return;
    }

    if (accion === "cancelar-editor") {
        cerrarEditorRutina();
        return;
    }

    if (accion === "seleccionar-dia") {
        diaActivoId = boton.dataset.diaId;
        itemSustitucionId = null;
        renderizarEditorRutina();
        return;
    }

    if (accion === "agregar-dia") {
        if (rutinaEnEdicion.dias.length >= 14) {
            mostrarAviso("Una rutina no puede tener más de 14 días.", "error");
            return;
        }
        const nuevoDia = crearDiaVacio(`Día ${rutinaEnEdicion.dias.length + 1}`);
        rutinaEnEdicion.dias.push(nuevoDia);
        diaActivoId = nuevoDia.id;
        itemSustitucionId = null;
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (accion === "borrar-dia") {
        if (rutinaEnEdicion.dias.length <= 1) {
            mostrarAviso("Una rutina debe tener al menos un día.", "aviso");
            return;
        }
        const diaId = boton.dataset.diaId;
        rutinaEnEdicion.dias = rutinaEnEdicion.dias.filter((item) => item.id !== diaId);
        if (diaActivoId === diaId) {
            diaActivoId = rutinaEnEdicion.dias[0]?.id ?? null;
        }
        itemSustitucionId = null;
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (accion === "subir-dia" || accion === "bajar-dia") {
        const indice = rutinaEnEdicion.dias.findIndex((item) => item.id === boton.dataset.diaId);
        const destino = accion === "subir-dia" ? indice - 1 : indice + 1;
        if (indice < 0 || destino < 0 || destino >= rutinaEnEdicion.dias.length) {
            return;
        }
        [rutinaEnEdicion.dias[indice], rutinaEnEdicion.dias[destino]] = [rutinaEnEdicion.dias[destino], rutinaEnEdicion.dias[indice]];
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (!dia) {
        return;
    }

    if (accion === "agregar-ejercicio") {
        const selector = document.getElementById("editor-selector-ejercicio");
        const ejercicioId = selector?.value ?? "";
        if (!ejercicioId) {
            mostrarAviso("Selecciona un ejercicio para añadirlo al día.", "aviso");
            return;
        }
        if (dia.ejercicios.length >= 40) {
            mostrarAviso("Cada día admite como máximo 40 ejercicios.", "error");
            return;
        }
        if (dia.ejercicios.some((item) => item.ejercicioId === ejercicioId)) {
            mostrarAviso("Ese ejercicio ya está en este día.", "aviso");
            return;
        }
        const item = crearEjercicioRutina(ejercicioId, {
            descansoSeg: normalizarEntero(dia.descansoSeg, 90, 0, 900)
        });
        dia.ejercicios.push(item);
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (accion === "quitar-ejercicio") {
        const itemId = boton.dataset.itemId;
        dia.ejercicios = dia.ejercicios.filter((item) => item.id !== itemId);
        if (itemSustitucionId === itemId) {
            itemSustitucionId = null;
        }
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (accion === "subir-ejercicio" || accion === "bajar-ejercicio") {
        const indice = dia.ejercicios.findIndex((item) => item.id === boton.dataset.itemId);
        const destino = accion === "subir-ejercicio" ? indice - 1 : indice + 1;
        if (indice < 0 || destino < 0 || destino >= dia.ejercicios.length) {
            return;
        }
        [dia.ejercicios[indice], dia.ejercicios[destino]] = [dia.ejercicios[destino], dia.ejercicios[indice]];
        editorSucio = true;
        renderizarEditorRutina();
        return;
    }

    if (accion === "sustituir-ejercicio") {
        const itemId = boton.dataset.itemId;
        itemSustitucionId = itemSustitucionId === itemId ? null : itemId;
        renderizarEditorRutina();
        return;
    }

    if (accion === "cancelar-sustitucion") {
        itemSustitucionId = null;
        renderizarEditorRutina();
        return;
    }

    if (accion === "aplicar-sustitucion") {
        const item = buscarItemEnDia(dia, boton.dataset.itemId);
        const ejercicioId = boton.dataset.ejercicioId;
        if (!item || !ejercicioId) {
            return;
        }
        if (dia.ejercicios.some((otro) => otro.id !== item.id && otro.ejercicioId === ejercicioId)) {
            mostrarAviso("Ese ejercicio ya está en este día.", "aviso");
            return;
        }
        item.ejercicioId = ejercicioId;
        item.pesoInicial = null;
        item.incremento = null;
        itemSustitucionId = null;
        editorSucio = true;
        renderizarEditorRutina();
        mostrarAviso("Ejercicio sustituido. Revisa series, repeticiones y peso inicial.", "info");
    }
}

function normalizarEntero(valor, porDefecto, minimo, maximo) {
    const numero = typeof valor === "number" ? valor : convertirNumeroDecimal(valor);
    if (!Number.isFinite(numero)) {
        return porDefecto;
    }
    return Math.max(minimo, Math.min(maximo, Math.round(numero)));
}

function parsearEntero(valor) {
    if (typeof valor === "number") {
        return Number.isInteger(valor) ? valor : Number.NaN;
    }
    const texto = String(valor ?? "").trim();
    if (texto === "") {
        return Number.NaN;
    }
    const numero = convertirNumeroDecimal(texto);
    return Number.isInteger(numero) ? numero : Number.NaN;
}

function parsearDecimalOpcional(valor) {
    if (valor === null || valor === undefined) {
        return null;
    }
    if (typeof valor === "number") {
        return valor;
    }
    const texto = String(valor).trim();
    if (texto === "") {
        return null;
    }
    const numero = convertirNumeroDecimal(texto);
    return Number.isFinite(numero) ? numero : Number.NaN;
}

function construirRutinaParaGuardar() {
    return {
        ...rutinaEnEdicion,
        nombre: String(rutinaEnEdicion.nombre ?? ""),
        descripcion: String(rutinaEnEdicion.descripcion ?? ""),
        objetivo: String(rutinaEnEdicion.objetivo ?? ""),
        nivel: rutinaEnEdicion.nivel,
        dias: rutinaEnEdicion.dias.map((dia) => ({
            ...dia,
            nombre: String(dia.nombre ?? ""),
            descansoSeg: normalizarEntero(dia.descansoSeg, 90, 0, 900),
            ejercicios: dia.ejercicios.map((item) => ({
                ...item,
                series: parsearEntero(item.series),
                repsMin: parsearEntero(item.repsMin),
                repsMax: parsearEntero(item.repsMax),
                descansoSeg: parsearEntero(item.descansoSeg),
                pesoInicial: parsearDecimalOpcional(item.pesoInicial),
                incremento: parsearDecimalOpcional(item.incremento),
                nota: String(item.nota ?? ""),
                superserie: String(item.superserie ?? "")
            }))
        }))
    };
}

function guardarRutinaDesdeEditor() {
    if (!rutinaEnEdicion) {
        return;
    }

    const datos = cargarDatos();
    const todos = obtenerTodosLosEjercicios(datos.ejerciciosPropios);
    const idsValidos = new Set(todos.map((ejercicio) => ejercicio.id));
    const validacion = validarRutina(construirRutinaParaGuardar(), idsValidos);

    if (!validacion.valido) {
        mostrarAviso(validacion.error, "error", 5200);
        return;
    }

    const rutina = validacion.rutina;
    rutina.creadaEl = esRutinaNueva ? hoyLocal() : (rutina.creadaEl ?? hoyLocal());
    rutina.actualizadaEl = hoyLocal();

    const indice = datos.rutinas.findIndex((item) => item.id === rutina.id);
    if (indice >= 0) {
        datos.rutinas[indice] = rutina;
    } else {
        datos.rutinas.push(rutina);
    }

    if (!datos.rutinaActivaId) {
        datos.rutinaActivaId = rutina.id;
    }

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar la rutina en este dispositivo.", "error", 6000);
        return;
    }

    document.getElementById("dialogo-rutina")?.close();
    rutinaEnEdicion = null;
    diaActivoId = null;
    itemSustitucionId = null;
    editorSucio = false;

    renderizarRutinas();
    mostrarAviso(esRutinaNueva ? "Rutina creada." : "Rutina guardada.", "exito");
}
