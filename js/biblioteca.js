// Biblioteca de ejercicios: búsqueda, filtros, ficha detallada y alternativas.
// Los ejercicios propios se crean y editan en ajustes.js, pero se listan aquí.
import { cargarDatos } from "./almacen.js";
import {
    CATEGORIAS,
    DIFICULTADES,
    EQUIPAMIENTOS,
    GRUPOS,
    normalizarNombre,
    obtenerAlternativas,
    obtenerEjercicio,
    obtenerTodosLosEjercicios
} from "./ejercicios.js";
import { agregarEjercicioAlEntrenamiento } from "./entrenos.js";
import { mostrarAviso } from "./ui.js";

const FILTROS_INICIALES = Object.freeze({
    busqueda: "",
    grupo: "Todos",
    equipamiento: "Todos",
    categoria: "Todas",
    dificultad: "Todas"
});

let inicializado = false;
let navegar = () => {};
let filtros = { ...FILTROS_INICIALES };
let detalleActualId = null;

export function inicializarBiblioteca({ irAPestana = () => {} } = {}) {
    if (inicializado) {
        return;
    }

    const buscador = document.getElementById("biblioteca-busqueda");
    const lista = document.getElementById("biblioteca-lista");
    const dialogoDetalle = document.getElementById("dialogo-detalle-ejercicio");

    if (!buscador || !lista || !dialogoDetalle) {
        return;
    }

    navegar = irAPestana;

    buscador.addEventListener("input", (evento) => {
        filtros.busqueda = evento.target.value;
        renderizarListaBiblioteca();
    });

    ["grupo", "equipamiento", "categoria", "dificultad"].forEach((tipo) => {
        document.getElementById(`biblioteca-filtros-${tipo}`)?.addEventListener("click", (evento) => {
            const boton = evento.target.closest("button[data-valor]");
            if (!boton) {
                return;
            }
            filtros[tipo] = boton.dataset.valor;
            renderizarFiltrosBiblioteca();
            renderizarListaBiblioteca();
        });
    });

    document.getElementById("btn-limpiar-filtros-biblioteca")?.addEventListener("click", () => {
        filtros = { ...FILTROS_INICIALES };
        buscador.value = "";
        renderizarFiltrosBiblioteca();
        renderizarListaBiblioteca();
    });

    lista.addEventListener("click", (evento) => {
        const boton = evento.target.closest("button[data-ejercicio-id]");
        if (!boton) {
            return;
        }
        abrirDetalleEjercicio(boton.dataset.ejercicioId);
    });

    document.getElementById("btn-cerrar-detalle-ejercicio")?.addEventListener("click", () => {
        dialogoDetalle.close();
    });

    dialogoDetalle.addEventListener("click", manejarClickDetalle);

    document.addEventListener("ironpulse:abrir-detalle-ejercicio", (evento) => {
        const ejercicioId = evento.detail?.ejercicioId;
        if (ejercicioId) {
            abrirDetalleEjercicio(ejercicioId);
        }
    });

    document.addEventListener("ironpulse:datos-actualizados", () => {
        const panel = document.getElementById("panel-biblioteca");
        if (!panel || panel.hidden) {
            return;
        }

        renderizarListaBiblioteca();

        if (dialogoDetalle.open && detalleActualId) {
            renderizarDetalleEjercicio();
        }
    });

    inicializado = true;
    renderizarBiblioteca();
}

export function renderizarBiblioteca() {
    const buscador = document.getElementById("biblioteca-busqueda");
    if (buscador && buscador.value !== filtros.busqueda) {
        buscador.value = filtros.busqueda;
    }

    renderizarFiltrosBiblioteca();
    renderizarListaBiblioteca();
}

function renderizarFiltrosBiblioteca() {
    crearFiltros("biblioteca-filtros-grupo", "grupo", ["Todos", ...GRUPOS]);
    crearFiltros("biblioteca-filtros-equipamiento", "equipamiento", ["Todos", ...EQUIPAMIENTOS]);
    crearFiltros("biblioteca-filtros-categoria", "categoria", ["Todas", ...CATEGORIAS]);
    crearFiltros("biblioteca-filtros-dificultad", "dificultad", ["Todas", ...DIFICULTADES]);
}

function crearFiltros(idContenedor, tipo, opciones) {
    const contenedor = document.getElementById(idContenedor);
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    opciones.forEach((opcion) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "filtro-grupo";
        boton.dataset.valor = opcion;
        const activo = filtros[tipo] === opcion;
        boton.setAttribute("aria-pressed", String(activo));
        boton.classList.toggle("activo", activo);
        boton.textContent = opcion;
        contenedor.appendChild(boton);
    });
}

function ejercicioCoincide(ejercicio) {
    const termino = normalizarNombre(filtros.busqueda);

    if (termino !== "") {
        const texto = normalizarNombre([
            ejercicio.nombre,
            ejercicio.grupo,
            ejercicio.descripcion ?? "",
            ejercicio.equipamiento ?? ""
        ].join(" "));
        if (!texto.includes(termino)) {
            return false;
        }
    }

    if (filtros.grupo !== "Todos" && ejercicio.grupo !== filtros.grupo) {
        return false;
    }
    if (filtros.equipamiento !== "Todos" && ejercicio.equipamiento !== filtros.equipamiento) {
        return false;
    }
    if (filtros.categoria !== "Todas" && ejercicio.tipo !== filtros.categoria) {
        return false;
    }
    if (filtros.dificultad !== "Todas" && ejercicio.dificultad !== filtros.dificultad) {
        return false;
    }

    return true;
}

function renderizarListaBiblioteca() {
    const contenedor = document.getElementById("biblioteca-lista");
    const contador = document.getElementById("biblioteca-contador");

    if (!contenedor || !contador) {
        return;
    }

    const datos = cargarDatos();
    const propios = new Set((datos.ejerciciosPropios ?? []).map((ejercicio) => ejercicio.id));
    const ejercicios = obtenerTodosLosEjercicios(datos.ejerciciosPropios)
        .filter(ejercicioCoincide)
        .sort((a, b) => (
            GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo)
            || a.nombre.localeCompare(b.nombre, "es")
        ));

    contenedor.replaceChildren();
    contador.textContent = `${ejercicios.length} ${ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`;

    if (ejercicios.length === 0) {
        const vacio = document.createElement("div");
        vacio.className = "estado-vacio";
        const titulo = document.createElement("h2");
        titulo.textContent = "Sin resultados";
        const texto = document.createElement("p");
        texto.textContent = "Prueba con otro nombre o limpia los filtros para ver toda la biblioteca.";
        vacio.append(titulo, texto);
        contenedor.appendChild(vacio);
        return;
    }

    const evitar = (datos.perfil?.ejerciciosEvitar ?? []).map(normalizarNombre).filter(Boolean);

    ejercicios.forEach((ejercicio) => {
        contenedor.appendChild(crearTarjetaBiblioteca(ejercicio, propios.has(ejercicio.id), evitar));
    });
}

function coincideConEvitar(nombre, evitar) {
    const nombreNormalizado = normalizarNombre(nombre);
    return evitar.some((item) => (
        item.length >= 2
        && (nombreNormalizado.includes(item) || item.includes(nombreNormalizado))
    ));
}

function crearTarjetaBiblioteca(ejercicio, esPropio, evitar) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-ejercicio-biblioteca";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-biblioteca-ejercicio";

    const titulo = document.createElement("h3");
    titulo.textContent = ejercicio.nombre;

    const bloqueEtiquetas = document.createElement("div");
    bloqueEtiquetas.className = "etiquetas-biblioteca";

    const etiquetaGrupo = document.createElement("span");
    etiquetaGrupo.className = "etiqueta-grupo";
    etiquetaGrupo.textContent = ejercicio.grupo;
    bloqueEtiquetas.appendChild(etiquetaGrupo);

    if (ejercicio.tipo) {
        bloqueEtiquetas.appendChild(crearEtiqueta(ejercicio.tipo, "etiqueta-neutra"));
    }
    if (ejercicio.equipamiento) {
        bloqueEtiquetas.appendChild(crearEtiqueta(ejercicio.equipamiento, "etiqueta-neutra"));
    }
    if (ejercicio.dificultad) {
        bloqueEtiquetas.appendChild(crearEtiqueta(ejercicio.dificultad, "etiqueta-dificultad"));
    }
    if (ejercicio.rankeable) {
        bloqueEtiquetas.appendChild(crearEtiqueta("Puntúa", "etiqueta-ranking"));
    }
    if (ejercicio.asistido) {
        bloqueEtiquetas.appendChild(crearEtiqueta("Asistido", "etiqueta-asistido"));
    }
    if (esPropio) {
        bloqueEtiquetas.appendChild(crearEtiqueta("Propio", "etiqueta-propio"));
    }
    if (coincideConEvitar(ejercicio.nombre, evitar)) {
        bloqueEtiquetas.appendChild(crearEtiqueta("A evitar", "etiqueta-evitar"));
    }

    cabecera.append(titulo, bloqueEtiquetas);

    const descripcion = document.createElement("p");
    descripcion.className = "descripcion-biblioteca";
    descripcion.textContent = ejercicio.descripcion
        ?? "Ejercicio propio. Consúltalo en tu sesión y rutinas; no puntúa en los rangos.";

    const acciones = document.createElement("div");
    acciones.className = "acciones-biblioteca-card";

    const botonDetalle = document.createElement("button");
    botonDetalle.type = "button";
    botonDetalle.className = "boton boton-secundario boton-pequeno";
    botonDetalle.dataset.ejercicioId = ejercicio.id;
    botonDetalle.textContent = "Ver ficha";

    acciones.appendChild(botonDetalle);
    tarjeta.append(cabecera, descripcion, acciones);

    return tarjeta;
}

function crearEtiqueta(texto, clase) {
    const etiqueta = document.createElement("span");
    etiqueta.className = clase;
    etiqueta.textContent = texto;
    return etiqueta;
}

function abrirDetalleEjercicio(ejercicioId) {
    const datos = cargarDatos();
    const ejercicio = obtenerEjercicio(ejercicioId, datos.ejerciciosPropios);

    if (!ejercicio) {
        mostrarAviso("No se encontró el ejercicio seleccionado.", "error");
        return;
    }

    const dialogo = document.getElementById("dialogo-detalle-ejercicio");
    if (!dialogo) {
        return;
    }

    detalleActualId = ejercicioId;
    renderizarDetalleEjercicio();

    if (!dialogo.open) {
        dialogo.showModal();
    }
}

function renderizarDetalleEjercicio() {
    const contenido = document.getElementById("detalle-ejercicio-contenido");
    const tituloDialogo = document.getElementById("titulo-detalle-ejercicio");
    if (!contenido || !detalleActualId) {
        return;
    }

    const datos = cargarDatos();
    const ejercicio = obtenerEjercicio(detalleActualId, datos.ejerciciosPropios);
    const dialogo = document.getElementById("dialogo-detalle-ejercicio");

    if (!ejercicio) {
        dialogo?.close();
        return;
    }

    if (tituloDialogo) {
        tituloDialogo.textContent = ejercicio.nombre;
    }

    contenido.replaceChildren();

    const etiquetas = document.createElement("div");
    etiquetas.className = "etiquetas-biblioteca detalle-etiquetas";
    [
        [ejercicio.grupo, "etiqueta-grupo"],
        [ejercicio.tipo, "etiqueta-neutra"],
        [ejercicio.equipamiento, "etiqueta-neutra"],
        [ejercicio.dificultad, "etiqueta-dificultad"],
        [ejercicio.rankeable ? "Puntúa en rangos" : "No puntúa en rangos", ejercicio.rankeable ? "etiqueta-ranking" : "etiqueta-neutra"],
        [ejercicio.asistido ? "Asistido" : null, "etiqueta-asistido"]
    ].forEach(([texto, clase]) => {
        if (texto) {
            etiquetas.appendChild(crearEtiqueta(texto, clase));
        }
    });
    contenido.appendChild(etiquetas);

    const evitar = (datos.perfil?.ejerciciosEvitar ?? []).map(normalizarNombre).filter(Boolean);
    if (coincideConEvitar(ejercicio.nombre, evitar)) {
        const aviso = document.createElement("p");
        aviso.className = "aviso-ejercicio-evitar";
        aviso.setAttribute("role", "note");
        aviso.textContent = "Este ejercicio coincide con tu lista de ejercicios a evitar en Perfil. Valora una alternativa antes de incluirlo.";
        contenido.appendChild(aviso);
    }

    if (ejercicio.descripcion) {
        const parrafo = document.createElement("p");
        parrafo.className = "descripcion-detalle-ejercicio";
        parrafo.textContent = ejercicio.descripcion;
        contenido.appendChild(parrafo);
    }

    if (Array.isArray(ejercicio.musculosSecundarios) && ejercicio.musculosSecundarios.length > 0) {
        const bloque = document.createElement("div");
        bloque.className = "bloque-detalle-ejercicio";
        const titulo = document.createElement("h3");
        titulo.textContent = "Músculos secundarios";
        const texto = document.createElement("p");
        texto.className = "texto-secundario";
        texto.textContent = ejercicio.musculosSecundarios.join(", ");
        bloque.append(titulo, texto);
        contenido.appendChild(bloque);
    }

    contenido.appendChild(crearListaDetalle("Instrucciones", ejercicio.instrucciones, true));
    contenido.appendChild(crearListaDetalle("Consejos", ejercicio.consejos, false));
    contenido.appendChild(crearListaDetalle("Errores frecuentes", ejercicio.errores, false));

    const alternativas = obtenerAlternativas(ejercicio.id, datos.ejerciciosPropios, 4);
    if (alternativas.length > 0) {
        const bloque = document.createElement("section");
        bloque.className = "bloque-detalle-ejercicio";
        const titulo = document.createElement("h3");
        titulo.textContent = "Alternativas compatibles";
        const lista = document.createElement("div");
        lista.className = "lista-alternativas";

        alternativas.forEach((alternativa) => {
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = "boton boton-secundario boton-pequeno";
            boton.dataset.accion = "ver-alternativa";
            boton.dataset.ejercicioId = alternativa.id;
            boton.textContent = alternativa.nombre;
            lista.appendChild(boton);
        });

        bloque.append(titulo, lista);
        contenido.appendChild(bloque);
    }

    const acciones = document.createElement("div");
    acciones.className = "acciones-detalle-ejercicio";

    const agregar = document.createElement("button");
    agregar.type = "button";
    agregar.className = "boton boton-primario boton-ancho";
    agregar.dataset.accion = "agregar-sesion";
    agregar.dataset.ejercicioId = ejercicio.id;
    agregar.textContent = "Añadir a mi sesión";

    const verEntrenar = document.createElement("button");
    verEntrenar.type = "button";
    verEntrenar.className = "boton boton-secundario boton-ancho";
    verEntrenar.dataset.accion = "ir-entrenar";
    verEntrenar.textContent = "Ir a Entrenar";

    acciones.append(agregar, verEntrenar);
    contenido.appendChild(acciones);
}

function crearListaDetalle(tituloTexto, elementos, ordenada) {
    const bloque = document.createElement("section");
    bloque.className = "bloque-detalle-ejercicio";

    const titulo = document.createElement("h3");
    titulo.textContent = tituloTexto;
    bloque.appendChild(titulo);

    if (!Array.isArray(elementos) || elementos.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = tituloTexto === "Instrucciones"
            ? "Este ejercicio propio no tiene instrucciones detalladas."
            : "Sin datos.";
        bloque.appendChild(vacio);
        return bloque;
    }

    const lista = document.createElement(ordenada ? "ol" : "ul");
    lista.className = "lista-detalle-ejercicio";

    elementos.forEach((elemento) => {
        const item = document.createElement("li");
        item.textContent = elemento;
        lista.appendChild(item);
    });

    bloque.appendChild(lista);
    return bloque;
}

function manejarClickDetalle(evento) {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) {
        return;
    }

    const accion = boton.dataset.accion;

    if (accion === "ver-alternativa") {
        abrirDetalleEjercicio(boton.dataset.ejercicioId);
        return;
    }

    if (accion === "agregar-sesion") {
        const agregado = agregarEjercicioAlEntrenamiento(boton.dataset.ejercicioId);
        if (agregado) {
            document.getElementById("dialogo-detalle-ejercicio")?.close();
            mostrarAviso("Ejercicio añadido a la sesión actual. Continúa en Entrenar.", "exito");
        }
        return;
    }

    if (accion === "ir-entrenar") {
        document.getElementById("dialogo-detalle-ejercicio")?.close();
        navegar("entrenar");
    }
}
