// Pantalla Perfil: datos personales, preferencias, progresión de cargas,
// evolución corporal, fotos de progreso, asistente, privacidad social y
// exportación de instantánea. Todo se guarda en localStorage (v2).
import { cargarDatos, guardarDatos } from "./almacen.js";
import { formatearFecha, hoyLocal, parsearFechaLocal } from "./fechas.js";
import {
    GRUPOS,
    obtenerEjercicio,
    obtenerTodosLosEjercicios
} from "./ejercicios.js";
import {
    CAMPOS_MEDIDA,
    calcularProgresoCorporal
} from "./estadisticas.js";
import { resumenPrivacidad, exportarInstantaneaSocial } from "./social.js";
import {
    confirmarAccion,
    convertirNumeroDecimal,
    formatearNumero,
    mostrarAviso
} from "./ui.js";

const MAX_FOTO_PERFIL = 390000;
const MAX_FOTO_PROGRESO = 880000;
const MAX_FOTOS = 80;

let inicializado = false;
let fotoPerfil = "";
let fotoPerfilModificada = false;

function $(id) {
    return document.getElementById(id);
}

function formatearCampoNumero(valor) {
    if (valor === null || valor === undefined || valor === "") {
        return "";
    }
    return String(valor).replace(".", ",");
}

function parsearNumero(texto) {
    const limpio = String(texto ?? "").trim();
    if (limpio === "") {
        return null;
    }
    return convertirNumeroDecimal(limpio);
}

function parsearEntero(texto) {
    const numero = parsearNumero(texto);
    return Number.isInteger(numero) ? numero : Number.NaN;
}

function normalizarLista(items) {
    return [...new Set(items.map((item) => String(item ?? "").trim()).filter(Boolean))];
}

export function inicializarPerfil() {
    if (inicializado) {
        return;
    }

    const formPerfil = $("form-perfil");
    const formProgresion = $("form-progresion");
    const formMedidas = $("form-medidas");
    const formFotos = $("form-fotos");
    const formPrivacidad = $("form-privacidad");
    const formAsistente = $("form-asistente-config");

    if (!formPerfil || !formProgresion || !formMedidas || !formFotos || !formPrivacidad || !formAsistente) {
        return;
    }

    formPerfil.addEventListener("submit", manejarEnvioPerfil);
    formProgresion.addEventListener("submit", manejarEnvioProgresion);
    formMedidas.addEventListener("submit", manejarEnvioMedidas);
    formFotos.addEventListener("submit", manejarEnvioFoto);
    formPrivacidad.addEventListener("submit", manejarEnvioPrivacidad);
    formAsistente.addEventListener("submit", manejarEnvioAsistente);

    $("perfil-foto-input")?.addEventListener("change", manejarSeleccionFotoPerfil);
    $("btn-quitar-foto")?.addEventListener("click", () => {
        fotoPerfil = "";
        fotoPerfilModificada = true;
        renderizarFotoPerfil();
    });

    $("btn-guardar-incremento")?.addEventListener("click", guardarIncrementoEjercicio);
    $("progresion-ejercicio")?.addEventListener("change", () => {
        const datos = cargarDatos();
        const ejercicioId = $("progresion-ejercicio")?.value ?? "";
        const incremento = datos.ajustes.progresion.incrementosPorEjercicio[ejercicioId];
        const input = $("progresion-incremento-ejercicio");
        if (input) {
            input.value = incremento ? formatearCampoNumero(incremento) : "";
        }
    });
    $("lista-incrementos")?.addEventListener("click", manejarClickIncrementos);

    $("lista-medidas")?.addEventListener("click", manejarClickMedidas);
    $("galeria-fotos")?.addEventListener("click", manejarClickFotos);
    $("foto-izquierda")?.addEventListener("change", () => renderizarComparadorFotos(cargarDatos()));
    $("foto-derecha")?.addEventListener("change", () => renderizarComparadorFotos(cargarDatos()));

    $("asistente-proveedor")?.addEventListener("change", actualizarCamposAsistente);
    $("btn-exportar-social")?.addEventListener("click", exportarSocial);

    document.addEventListener("ironpulse:datos-actualizados", () => {
        const panel = $("panel-perfil");
        if (!panel || panel.hidden) {
            return;
        }

        const datos = cargarDatos();
        renderizarListasDerivadas(datos);
    });

    inicializado = true;
    renderizarPerfil();
}

export function renderizarPerfil() {
    const datos = cargarDatos();
    renderizarDatosPerfil(datos);
    renderizarFormularioProgresion(datos);
    renderizarIncrementos(datos);
    renderizarMedidas(datos);
    renderizarFotos(datos);
    renderizarPrivacidad(datos);
    renderizarConfigAsistente(datos);
    renderizarListasDerivadas(datos);
}

function renderizarListasDerivadas(datos) {
    renderizarIncrementos(datos);
    renderizarMedidas(datos);
    renderizarFotos(datos);
    renderizarResumenPrivacidad(datos);
}

// ---------------------------------------------------------------------------
// Perfil y preferencias
// ---------------------------------------------------------------------------

function renderizarDatosPerfil(datos) {
    const perfil = datos.perfil;

    const radios = document.querySelectorAll('#form-ajustes input[name="sexo"]');
    radios.forEach((radio) => {
        radio.checked = radio.value === (datos.ajustes.sexo ?? "");
    });
    if ($("peso-corporal")) {
        $("peso-corporal").value = formatearCampoNumero(datos.ajustes.pesoCorporal);
    }
    if ($("objetivo-semanal")) {
        $("objetivo-semanal").value = String(datos.ajustes.objetivoSemanal);
    }

    if ($("perfil-nombre")) $("perfil-nombre").value = perfil.nombre ?? "";
    if ($("perfil-altura")) $("perfil-altura").value = perfil.alturaCm === null ? "" : String(perfil.alturaCm);
    if ($("perfil-objetivo")) $("perfil-objetivo").value = perfil.objetivo ?? "";
    if ($("perfil-experiencia")) $("perfil-experiencia").value = perfil.experiencia ?? "";
    if ($("perfil-duracion")) $("perfil-duracion").value = String(perfil.duracionHabitual ?? 60);
    if ($("perfil-lugar")) $("perfil-lugar").value = perfil.lugar ?? "";
    if ($("perfil-evitar")) $("perfil-evitar").value = (perfil.ejerciciosEvitar ?? []).join(", ");
    if ($("perfil-preferencias")) $("perfil-preferencias").value = perfil.preferencias ?? "";

    marcarCasillas('input[name="dias-disponibles"]', (perfil.diasDisponibles ?? []).map(String));
    marcarCasillas('input[name="perfil-equipamiento"]', perfil.equipamiento ?? []);
    marcarCasillas('input[name="perfil-grupos"]', perfil.gruposPrioritarios ?? []);

    fotoPerfil = perfil.foto ?? "";
    fotoPerfilModificada = false;
    renderizarFotoPerfil();
    if ($("perfil-foto-input")) {
        $("perfil-foto-input").value = "";
    }
}

function marcarCasillas(selector, seleccionados) {
    const conjunto = new Set(seleccionados);
    document.querySelectorAll(selector).forEach((input) => {
        input.checked = conjunto.has(input.value);
    });
}

function leerCasillas(selector) {
    return Array.from(document.querySelectorAll(selector))
        .filter((input) => input.checked)
        .map((input) => input.value);
}

function renderizarFotoPerfil() {
    const contenedor = $("perfil-foto-previsualizacion");
    const botonQuitar = $("btn-quitar-foto");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    if (typeof fotoPerfil === "string" && fotoPerfil.startsWith("data:image/")) {
        const imagen = document.createElement("img");
        imagen.src = fotoPerfil;
        imagen.alt = "Foto de perfil";
        contenedor.appendChild(imagen);
        if (botonQuitar) botonQuitar.hidden = false;
    } else {
        const nombre = $("perfil-nombre")?.value.trim() ?? "";
        contenedor.textContent = nombre ? nombre.slice(0, 1).toUpperCase() : "IP";
        if (botonQuitar) botonQuitar.hidden = true;
    }
}

async function manejarSeleccionFotoPerfil(evento) {
    const archivo = evento.target.files?.[0] ?? null;
    if (!archivo) {
        return;
    }

    try {
        const dataUrl = await comprimirImagen(archivo, {
            maxLado: 480,
            maxCaracteres: MAX_FOTO_PERFIL,
            calidadInicial: 0.82
        });
        fotoPerfil = dataUrl;
        fotoPerfilModificada = true;
        renderizarFotoPerfil();
        mostrarAviso("Foto lista. Pulsa «Guardar perfil» para aplicarla.", "info");
    } catch (error) {
        console.warn("No se pudo procesar la foto de perfil.", error);
        mostrarAviso(error.message || "No se pudo procesar la imagen.", "error", 5000);
    } finally {
        evento.target.value = "";
    }
}

function manejarEnvioPerfil(evento) {
    evento.preventDefault();
    const datos = cargarDatos();

    const nombre = $("perfil-nombre")?.value.trim() ?? "";
    if (nombre.length > 40) {
        mostrarAviso("El nombre no puede superar 40 caracteres.", "error");
        return;
    }

    const alturaTexto = $("perfil-altura")?.value.trim() ?? "";
    let alturaCm = null;
    if (alturaTexto !== "") {
        const numero = parsearNumero(alturaTexto);
        if (!Number.isFinite(numero) || numero < 100 || numero > 250) {
            mostrarAviso("La altura debe estar entre 100 y 250 cm.", "error");
            return;
        }
        alturaCm = Math.round(numero);
    }

    const duracion = parsearEntero($("perfil-duracion")?.value ?? "");
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 240) {
        mostrarAviso("La duración habitual debe estar entre 15 y 240 minutos.", "error");
        return;
    }

    const lugar = $("perfil-lugar")?.value.trim().slice(0, 30) ?? "";
    const preferencias = $("perfil-preferencias")?.value.trim().slice(0, 500) ?? "";
    const objetivo = $("perfil-objetivo")?.value ?? "";
    const experiencia = $("perfil-experiencia")?.value ?? "";

    const evitar = normalizarLista(
        ($("perfil-evitar")?.value ?? "")
            .split(/[,;\n]+/)
            .map((item) => item.trim().slice(0, 80))
    ).slice(0, 60);

    const dias = leerCasillas('input[name="dias-disponibles"]')
        .map(Number)
        .filter((dia) => Number.isInteger(dia) && dia >= 1 && dia <= 7)
        .sort((a, b) => a - b);

    const equipamiento = leerCasillas('input[name="perfil-equipamiento"]');
    const gruposPrioritarios = leerCasillas('input[name="perfil-grupos"]');

    const perfil = {
        ...datos.perfil,
        nombre,
        foto: fotoPerfilModificada ? fotoPerfil : (datos.perfil.foto ?? ""),
        alturaCm,
        objetivo,
        experiencia,
        diasDisponibles: dias,
        duracionHabitual: duracion,
        equipamiento,
        lugar,
        gruposPrioritarios,
        ejerciciosEvitar: evitar,
        preferencias,
        unidades: "kg"
    };

    if (perfil.foto.length > 400000) {
        mostrarAviso("La foto de perfil es demasiado grande.", "error");
        return;
    }

    datos.perfil = perfil;

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar el perfil en este dispositivo.", "error");
        return;
    }

    fotoPerfilModificada = false;
    renderizarDatosPerfil(cargarDatos());
    mostrarAviso("Perfil guardado.", "exito");
}

// ---------------------------------------------------------------------------
// Progresión
// ---------------------------------------------------------------------------

function renderizarFormularioProgresion(datos) {
    const progresion = datos.ajustes.progresion;

    if ($("progresion-incremento-defecto")) {
        $("progresion-incremento-defecto").value = formatearCampoNumero(progresion.incrementoDefecto);
    }
    if ($("progresion-variacion")) {
        $("progresion-variacion").value = formatearCampoNumero(progresion.variacionEstableKg);
    }
    if ($("progresion-deload-activa")) {
        $("progresion-deload-activa").checked = Boolean(progresion.deload.activa);
    }
    if ($("progresion-deload-semanas")) {
        $("progresion-deload-semanas").value = String(progresion.deload.cadaSemanas ?? 0);
    }
    if ($("progresion-deload-reduccion")) {
        $("progresion-deload-reduccion").value = String(progresion.deload.reduccionPct ?? 10);
    }

    const selector = $("progresion-ejercicio");
    if (selector) {
        const seleccionado = selector.value;
        selector.replaceChildren();
        const inicial = document.createElement("option");
        inicial.value = "";
        inicial.textContent = "Selecciona un ejercicio";
        selector.appendChild(inicial);

        const ejercicios = obtenerTodosLosEjercicios(datos.ejerciciosPropios);
        GRUPOS.forEach((grupo) => {
            const delGrupo = ejercicios
                .filter((ejercicio) => ejercicio.grupo === grupo)
                .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
            if (delGrupo.length === 0) return;
            const optgroup = document.createElement("optgroup");
            optgroup.label = grupo;
            delGrupo.forEach((ejercicio) => {
                const opcion = document.createElement("option");
                opcion.value = ejercicio.id;
                opcion.textContent = ejercicio.nombre;
                optgroup.appendChild(opcion);
            });
            selector.appendChild(optgroup);
        });

        selector.value = seleccionado && Array.from(selector.options).some((op) => op.value === seleccionado)
            ? seleccionado
            : "";
    }
}

function manejarEnvioProgresion(evento) {
    evento.preventDefault();
    const datos = cargarDatos();

    const incremento = parsearNumero($("progresion-incremento-defecto")?.value ?? "");
    if (!Number.isFinite(incremento) || incremento < 0.5 || incremento > 20) {
        mostrarAviso("El incremento por defecto debe estar entre 0,5 y 20 kg.", "error");
        return;
    }

    const variacion = parsearNumero($("progresion-variacion")?.value ?? "");
    if (!Number.isFinite(variacion) || variacion < 0.5 || variacion > 30) {
        mostrarAviso("La variación estable debe estar entre 0,5 y 30 kg.", "error");
        return;
    }

    const deloadActiva = Boolean($("progresion-deload-activa")?.checked);
    const deloadSemanas = parsearEntero($("progresion-deload-semanas")?.value ?? "0");
    if (!Number.isInteger(deloadSemanas) || deloadSemanas < 0 || deloadSemanas > 52) {
        mostrarAviso("La descarga automática debe ser un número entero entre 0 y 52 semanas.", "error");
        return;
    }

    const reduccion = parsearEntero($("progresion-deload-reduccion")?.value ?? "10");
    if (!Number.isInteger(reduccion) || reduccion < 5 || reduccion > 50) {
        mostrarAviso("La reducción de descarga debe estar entre 5 y 50 %.", "error");
        return;
    }

    datos.ajustes.progresion = {
        ...datos.ajustes.progresion,
        incrementoDefecto: incremento,
        variacionEstableKg: variacion,
        deload: {
            activa: deloadActiva,
            cadaSemanas: deloadSemanas,
            reduccionPct: reduccion
        }
    };

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar la configuración de progresión.", "error");
        return;
    }

    renderizarFormularioProgresion(datos);
    mostrarAviso("Configuración de progresión guardada.", "exito");
}

function renderizarIncrementos(datos) {
    const contenedor = $("lista-incrementos");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();
    const incrementos = datos.ajustes.progresion.incrementosPorEjercicio ?? {};
    const entradas = Object.entries(incrementos);

    if (entradas.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "No hay incrementos personalizados. Se usará el incremento por defecto.";
        contenedor.appendChild(vacio);
        return;
    }

    entradas
        .sort(([idA], [idB]) => {
            const nombreA = obtenerEjercicio(idA, datos.ejerciciosPropios)?.nombre ?? idA;
            const nombreB = obtenerEjercicio(idB, datos.ejerciciosPropios)?.nombre ?? idB;
            return nombreA.localeCompare(nombreB, "es");
        })
        .forEach(([ejercicioId, valor]) => {
            const ejercicio = obtenerEjercicio(ejercicioId, datos.ejerciciosPropios);
            const fila = document.createElement("div");
            fila.className = "fila-compacta";

            const nombre = document.createElement("span");
            nombre.textContent = ejercicio?.nombre ?? "Ejercicio no disponible";

            const bloqueDerecha = document.createElement("span");
            bloqueDerecha.className = "fila-incremento-valor";
            const valorTexto = document.createElement("strong");
            valorTexto.textContent = `${formatearNumero(valor, 2).replace(/0+$/, "").replace(/,$/, "")} kg`;
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = "boton boton-texto boton-pequeno peligro";
            boton.dataset.accion = "quitar-incremento";
            boton.dataset.id = ejercicioId;
            boton.textContent = "Quitar";
            bloqueDerecha.append(valorTexto, boton);

            fila.append(nombre, bloqueDerecha);
            contenedor.appendChild(fila);
        });
}

function guardarIncrementoEjercicio() {
    const ejercicioId = $("progresion-ejercicio")?.value ?? "";
    if (!ejercicioId) {
        mostrarAviso("Selecciona un ejercicio.", "aviso");
        return;
    }

    const valor = parsearNumero($("progresion-incremento-ejercicio")?.value ?? "");
    if (!Number.isFinite(valor) || valor < 0.5 || valor > 20) {
        mostrarAviso("El incremento del ejercicio debe estar entre 0,5 y 20 kg.", "error");
        return;
    }

    const datos = cargarDatos();
    datos.ajustes.progresion.incrementosPorEjercicio = {
        ...datos.ajustes.progresion.incrementosPorEjercicio,
        [ejercicioId]: valor
    };

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar el incremento.", "error");
        return;
    }

    const ejercicio = obtenerEjercicio(ejercicioId, datos.ejerciciosPropios);
    renderizarIncrementos(datos);
    mostrarAviso(`Incremento guardado para ${ejercicio?.nombre ?? "el ejercicio"}.`, "exito");
}

function manejarClickIncrementos(evento) {
    const boton = evento.target.closest('button[data-accion="quitar-incremento"]');
    if (!boton) {
        return;
    }

    const ejercicioId = boton.dataset.id;
    const datos = cargarDatos();
    delete datos.ajustes.progresion.incrementosPorEjercicio[ejercicioId];

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo quitar el incremento.", "error");
        return;
    }

    renderizarIncrementos(datos);
    const input = $("progresion-incremento-ejercicio");
    if (input && $("progresion-ejercicio")?.value === ejercicioId) {
        input.value = "";
    }
    mostrarAviso("Incremento personalizado eliminado.", "exito");
}

// ---------------------------------------------------------------------------
// Medidas corporales
// ---------------------------------------------------------------------------

function renderizarMedidas(datos) {
    const formulario = $("form-medidas");
    const fechaInput = $("medidas-fecha");
    if (formulario && fechaInput && !fechaInput.value) {
        fechaInput.value = hoyLocal();
    }

    const contenedor = $("lista-medidas");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();
    const medidas = [...(datos.medidasCorporales ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));

    if (medidas.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Aún no hay medidas corporales guardadas.";
        contenedor.appendChild(vacio);
        return;
    }

    medidas.forEach((registro) => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta-medida";

        const cabecera = document.createElement("div");
        cabecera.className = "tarjeta-medida-cabecera";
        const fecha = document.createElement("strong");
        fecha.textContent = formatearFecha(registro.fecha);
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-texto boton-pequeno peligro";
        boton.dataset.accion = "borrar-medida";
        boton.dataset.fecha = registro.fecha;
        boton.textContent = "Borrar";
        cabecera.append(fecha, boton);

        const valores = document.createElement("p");
        valores.className = "tarjeta-medida-valores";
        valores.textContent = CAMPOS_MEDIDA
            .filter((campo) => Number.isFinite(Number(registro[campo.clave])))
            .map((campo) => `${campo.nombre}: ${formatearNumero(registro[campo.clave], 1)} cm`)
            .join(" · ");

        tarjeta.append(cabecera, valores);
        contenedor.appendChild(tarjeta);
    });
}

function manejarEnvioMedidas(evento) {
    evento.preventDefault();
    const fecha = $("medidas-fecha")?.value ?? "";
    if (!parsearFechaLocal(fecha)) {
        mostrarAviso("Selecciona una fecha válida.", "error");
        return;
    }

    const registro = { fecha };
    let camposRellenos = 0;

    for (const campo of CAMPOS_MEDIDA) {
        const input = document.querySelector(`[data-campo-medida="${campo.clave}"]`);
        const texto = input?.value.trim() ?? "";
        if (texto === "") {
            continue;
        }
        const valor = parsearNumero(texto);
        if (!Number.isFinite(valor) || valor < 10 || valor > 300) {
            mostrarAviso(`${campo.nombre} debe estar entre 10 y 300 cm.`, "error");
            input?.focus();
            return;
        }
        registro[campo.clave] = Math.round(valor * 10) / 10;
        camposRellenos += 1;
    }

    if (camposRellenos === 0) {
        mostrarAviso("Introduce al menos una medida corporal.", "aviso");
        return;
    }

    const datos = cargarDatos();
    datos.medidasCorporales = (datos.medidasCorporales ?? []).filter((item) => item.fecha !== fecha);
    datos.medidasCorporales.push(registro);
    datos.medidasCorporales.sort((a, b) => a.fecha.localeCompare(b.fecha));

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudieron guardar las medidas.", "error");
        return;
    }

    CAMPOS_MEDIDA.forEach((campo) => {
        const input = document.querySelector(`[data-campo-medida="${campo.clave}"]`);
        if (input) input.value = "";
    });
    renderizarMedidas(datos);
    mostrarAviso("Medidas guardadas.", "exito");
}

async function manejarClickMedidas(evento) {
    const boton = evento.target.closest('button[data-accion="borrar-medida"]');
    if (!boton) {
        return;
    }

    const fecha = boton.dataset.fecha;
    const confirmado = await confirmarAccion({
        titulo: "Borrar medidas",
        mensaje: `Se eliminarán las medidas corporales del ${formatearFecha(fecha)}.`,
        textoAceptar: "Borrar medidas"
    });

    if (!confirmado) {
        return;
    }

    const datos = cargarDatos();
    datos.medidasCorporales = datos.medidasCorporales.filter((item) => item.fecha !== fecha);

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudieron borrar las medidas.", "error");
        return;
    }

    renderizarMedidas(datos);
    mostrarAviso("Medidas borradas.", "exito");
}

// ---------------------------------------------------------------------------
// Fotos de progreso
// ---------------------------------------------------------------------------

function renderizarFotos(datos) {
    const fechaInput = $("fotos-fecha");
    if (fechaInput && !fechaInput.value) {
        fechaInput.value = hoyLocal();
    }

    const galeria = $("galeria-fotos");
    const comparador = $("comparador-fotos");
    if (!galeria || !comparador) {
        return;
    }

    const fotos = [...(datos.fotosProgreso ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));

    galeria.replaceChildren();

    if (fotos.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Aún no hay fotos de progreso.";
        galeria.appendChild(vacio);
        comparador.hidden = true;
        return;
    }

    fotos.forEach((foto) => {
        const tarjeta = document.createElement("figure");
        tarjeta.className = "tarjeta-foto";

        const imagen = document.createElement("img");
        imagen.src = foto.dataUrl;
        imagen.alt = foto.nota ? `Foto de progreso: ${foto.nota}` : `Foto de progreso del ${formatearFecha(foto.fecha)}`;
        imagen.loading = "lazy";

        const pie = document.createElement("figcaption");
        const fecha = document.createElement("strong");
        fecha.textContent = formatearFecha(foto.fecha);
        pie.appendChild(fecha);
        if (foto.nota) {
            const nota = document.createElement("span");
            nota.textContent = foto.nota;
            pie.appendChild(nota);
        }

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-texto boton-pequeno peligro";
        boton.dataset.accion = "borrar-foto";
        boton.dataset.id = foto.id;
        boton.textContent = "Borrar";
        pie.appendChild(boton);

        tarjeta.append(imagen, pie);
        galeria.appendChild(tarjeta);
    });

    const hayComparador = fotos.length >= 2;
    comparador.hidden = !hayComparador;

    if (hayComparador) {
        const ordenadas = [...fotos].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
        const selectIzquierda = $("foto-izquierda");
        const selectDerecha = $("foto-derecha");
        const izquierdaPrevia = selectIzquierda?.value ?? "";
        const derechaPrevia = selectDerecha?.value ?? "";

        rellenarSelectorFotos(selectIzquierda, ordenadas);
        rellenarSelectorFotos(selectDerecha, ordenadas);

        if (selectIzquierda) {
            selectIzquierda.value = ordenadas.some((foto) => foto.id === izquierdaPrevia)
                ? izquierdaPrevia
                : ordenadas[0].id;
        }
        if (selectDerecha) {
            selectDerecha.value = ordenadas.some((foto) => foto.id === derechaPrevia)
                ? derechaPrevia
                : ordenadas[ordenadas.length - 1].id;
        }

        renderizarComparadorFotos(datos);
    }
}

function rellenarSelectorFotos(select, fotos) {
    if (!select) {
        return;
    }
    select.replaceChildren();
    fotos.forEach((foto) => {
        const opcion = document.createElement("option");
        opcion.value = foto.id;
        opcion.textContent = `${formatearFecha(foto.fecha)}${foto.nota ? ` · ${foto.nota}` : ""}`;
        select.appendChild(opcion);
    });
}

function renderizarComparadorFotos(datos) {
    const vista = $("comparador-fotos-vista");
    const izquierdaId = $("foto-izquierda")?.value ?? "";
    const derechaId = $("foto-derecha")?.value ?? "";
    if (!vista) {
        return;
    }

    vista.replaceChildren();
    const fotos = datos.fotosProgreso ?? [];
    const izquierda = fotos.find((foto) => foto.id === izquierdaId);
    const derecha = fotos.find((foto) => foto.id === derechaId);

    if (!izquierda || !derecha) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Selecciona dos fotos para compararlas.";
        vista.appendChild(vacio);
        return;
    }

    vista.append(
        crearFiguraComparacion(izquierda, "Antes"),
        crearFiguraComparacion(derecha, "Después")
    );

    const fechaIzquierda = parsearFechaLocal(izquierda.fecha);
    const fechaDerecha = parsearFechaLocal(derecha.fecha);
    let textoDias = "Misma fecha";
    if (fechaIzquierda && fechaDerecha) {
        const dias = Math.round((fechaDerecha - fechaIzquierda) / (24 * 60 * 60 * 1000));
        if (dias !== 0) {
            textoDias = dias > 0 ? `${dias} ${dias === 1 ? "día" : "días"} de diferencia` : `${Math.abs(dias)} ${Math.abs(dias) === 1 ? "día" : "días"} en orden inverso`;
        }
    }

    const resumen = document.createElement("p");
    resumen.className = "comparador-diferencia";
    resumen.textContent = textoDias;
    vista.appendChild(resumen);
}

function crearFiguraComparacion(foto, etiqueta) {
    const figura = document.createElement("figure");
    figura.className = "comparador-figura";

    const imagen = document.createElement("img");
    imagen.src = foto.dataUrl;
    imagen.alt = `Foto de progreso (${etiqueta.toLowerCase()}) del ${formatearFecha(foto.fecha)}`;

    const pie = document.createElement("figcaption");
    const titulo = document.createElement("strong");
    titulo.textContent = `${etiqueta} · ${formatearFecha(foto.fecha)}`;
    pie.appendChild(titulo);
    if (foto.nota) {
        const nota = document.createElement("span");
        nota.textContent = foto.nota;
        pie.appendChild(nota);
    }

    figura.append(imagen, pie);
    return figura;
}

async function manejarEnvioFoto(evento) {
    evento.preventDefault();
    const fecha = $("fotos-fecha")?.value ?? "";
    const archivo = $("fotos-archivo")?.files?.[0] ?? null;
    const nota = $("fotos-nota")?.value.trim().slice(0, 160) ?? "";

    if (!parsearFechaLocal(fecha)) {
        mostrarAviso("Selecciona una fecha válida.", "error");
        return;
    }
    if (!archivo) {
        mostrarAviso("Selecciona una imagen.", "aviso");
        return;
    }

    const datos = cargarDatos();
    if (datos.fotosProgreso.length >= MAX_FOTOS) {
        mostrarAviso(`Ya tienes ${MAX_FOTOS} fotos. Borra alguna antes de añadir otra.`, "error", 5000);
        return;
    }

    const boton = $("btn-guardar-foto");
    if (boton) {
        boton.disabled = true;
        boton.textContent = "Procesando...";
    }

    try {
        const dataUrl = await comprimirImagen(archivo, {
            maxLado: 720,
            maxCaracteres: MAX_FOTO_PROGRESO,
            calidadInicial: 0.78
        });

        datos.fotosProgreso.push({
            id: `foto-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            fecha,
            dataUrl,
            nota
        });

        if (!guardarDatos(datos)) {
            mostrarAviso("No se pudo guardar la foto. Revisa el espacio del dispositivo.", "error", 6000);
            return;
        }

        const formulario = $("form-fotos");
        formulario?.reset();
        if ($("fotos-fecha")) $("fotos-fecha").value = hoyLocal();
        renderizarFotos(datos);
        mostrarAviso("Foto de progreso guardada.", "exito");
    } catch (error) {
        console.warn("No se pudo procesar la foto de progreso.", error);
        mostrarAviso(error.message || "No se pudo procesar la imagen.", "error", 5000);
    } finally {
        if (boton) {
            boton.disabled = false;
            boton.textContent = "Añadir foto";
        }
    }
}

async function manejarClickFotos(evento) {
    const boton = evento.target.closest('button[data-accion="borrar-foto"]');
    if (!boton) {
        return;
    }

    const id = boton.dataset.id;
    const confirmado = await confirmarAccion({
        titulo: "Borrar foto de progreso",
        mensaje: "Esta foto se eliminará de este dispositivo y no se podrá recuperar.",
        textoAceptar: "Borrar foto"
    });

    if (!confirmado) {
        return;
    }

    const datos = cargarDatos();
    datos.fotosProgreso = datos.fotosProgreso.filter((foto) => foto.id !== id);

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo borrar la foto.", "error");
        return;
    }

    renderizarFotos(datos);
    mostrarAviso("Foto borrada.", "exito");
}

function comprimirImagen(archivo, { maxLado, maxCaracteres, calidadInicial = 0.8 }) {
    if (!archivo || !String(archivo.type || "").startsWith("image/")) {
        return Promise.reject(new Error("Selecciona un archivo de imagen válido."));
    }

    return cargarImagen(archivo).then((imagen) => {
        const anchoOriginal = imagen.naturalWidth || imagen.width;
        const altoOriginal = imagen.naturalHeight || imagen.height;

        if (!anchoOriginal || !altoOriginal) {
            throw new Error("La imagen no es válida.");
        }

        let lado = maxLado;

        for (let intento = 0; intento < 8; intento += 1) {
            const escala = Math.min(1, lado / Math.max(anchoOriginal, altoOriginal));
            const ancho = Math.max(1, Math.round(anchoOriginal * escala));
            const alto = Math.max(1, Math.round(altoOriginal * escala));

            const canvas = document.createElement("canvas");
            canvas.width = ancho;
            canvas.height = alto;
            const contexto = canvas.getContext("2d");
            if (!contexto) {
                throw new Error("No se pudo procesar la imagen en este dispositivo.");
            }
            contexto.fillStyle = "#ffffff";
            contexto.fillRect(0, 0, ancho, alto);
            contexto.drawImage(imagen, 0, 0, ancho, alto);

            let calidad = calidadInicial;
            for (let paso = 0; paso < 4; paso += 1) {
                const dataUrl = canvas.toDataURL("image/jpeg", calidad);
                if (dataUrl.length <= maxCaracteres) {
                    return dataUrl;
                }
                calidad = Math.max(0.35, calidad - 0.15);
            }

            lado = Math.floor(lado * 0.75);
        }

        throw new Error("La imagen no se pudo comprimir lo suficiente. Prueba con una imagen más pequeña.");
    });
}

function cargarImagen(archivo) {
    return new Promise((resolver, rechazar) => {
        const url = URL.createObjectURL(archivo);
        const imagen = new Image();
        imagen.onload = () => {
            URL.revokeObjectURL(url);
            resolver(imagen);
        };
        imagen.onerror = () => {
            URL.revokeObjectURL(url);
            rechazar(new Error("No se pudo leer la imagen seleccionada."));
        };
        imagen.src = url;
    });
}

// ---------------------------------------------------------------------------
// Privacidad / social
// ---------------------------------------------------------------------------

function renderizarPrivacidad(datos) {
    const privacidad = datos.perfil.privacidad ?? {};
    if ($("privacidad-perfil-publico")) $("privacidad-perfil-publico").checked = Boolean(privacidad.perfilPublico);
    if ($("privacidad-compartir-entrenos")) $("privacidad-compartir-entrenos").checked = Boolean(privacidad.compartirEntrenos);
    if ($("privacidad-compartir-fotos")) $("privacidad-compartir-fotos").checked = Boolean(privacidad.compartirFotos);
    if ($("privacidad-permitir-seguidores")) $("privacidad-permitir-seguidores").checked = Boolean(privacidad.permitirSeguidores);
    renderizarResumenPrivacidad(datos);
}

function renderizarResumenPrivacidad(datos) {
    const contenedor = $("resumen-privacidad");
    if (!contenedor) {
        return;
    }

    const resumen = resumenPrivacidad(datos);
    const lineas = [
        ["Perfil público", resumen.perfilPublico ? "Sí" : "No"],
        ["Compartir entrenamientos y récords", resumen.compartirEntrenos ? "Sí" : "No"],
        ["Compartir foto de perfil", resumen.compartirFotos ? "Sí" : "No"],
        ["Permitir seguidores", resumen.permitirSeguidores ? "Sí" : "No"],
        ["Sincronización con servidor", resumen.sincronizacionDisponible ? "Disponible" : "No disponible (solo instantánea local)"]
    ];

    contenedor.replaceChildren();

    lineas.forEach(([etiqueta, valor]) => {
        const fila = document.createElement("div");
        fila.className = "fila-resumen-privacidad";
        const nombre = document.createElement("span");
        nombre.textContent = etiqueta;
        const estado = document.createElement("strong");
        estado.textContent = valor;
        fila.append(nombre, estado);
        contenedor.appendChild(fila);
    });

    if (!resumen.perfilPublico) {
        const aviso = document.createElement("p");
        aviso.className = "nota-privacidad";
        aviso.textContent = "Con el perfil privado, la instantánea exportada no incluirá tu perfil ni publicaciones.";
        contenedor.appendChild(aviso);
    }
}

function manejarEnvioPrivacidad(evento) {
    evento.preventDefault();
    const datos = cargarDatos();

    datos.perfil.privacidad = {
        perfilPublico: Boolean($("privacidad-perfil-publico")?.checked),
        compartirEntrenos: Boolean($("privacidad-compartir-entrenos")?.checked),
        compartirFotos: Boolean($("privacidad-compartir-fotos")?.checked),
        permitirSeguidores: Boolean($("privacidad-permitir-seguidores")?.checked)
    };

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar la configuración de privacidad.", "error");
        return;
    }

    renderizarPrivacidad(datos);
    mostrarAviso("Preferencias de privacidad guardadas.", "exito");
}

function exportarSocial() {
    const datos = cargarDatos();
    const instantanea = exportarInstantaneaSocial(datos);
    const texto = JSON.stringify(instantanea, null, 2);
    const archivo = new Blob([texto], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = `ironpulse-social-${hoyLocal()}.json`;
    enlace.rel = "noopener";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    mostrarAviso(
        instantanea.perfil
            ? "Instantánea social exportada con datos saneados."
            : "Instantánea exportada sin perfil público (solo datos permitidos).",
        "exito",
        4500
    );
}

// ---------------------------------------------------------------------------
// Asistente
// ---------------------------------------------------------------------------

function renderizarConfigAsistente(datos) {
    const asistente = datos.asistente ?? {};
    if ($("asistente-proveedor")) $("asistente-proveedor").value = asistente.proveedor === "compatible" ? "compatible" : "local";
    if ($("asistente-endpoint")) $("asistente-endpoint").value = asistente.endpoint ?? "";
    if ($("asistente-modelo")) $("asistente-modelo").value = asistente.modelo ?? "";
    if ($("asistente-clave")) $("asistente-clave").value = asistente.clave ?? "";
    actualizarCamposAsistente();
}

function actualizarCamposAsistente() {
    const contenedor = $("asistente-campos-compatible");
    if (!contenedor) {
        return;
    }
    contenedor.hidden = $("asistente-proveedor")?.value !== "compatible";
}

function manejarEnvioAsistente(evento) {
    evento.preventDefault();
    const proveedor = $("asistente-proveedor")?.value === "compatible" ? "compatible" : "local";
    const endpoint = $("asistente-endpoint")?.value.trim().slice(0, 300) ?? "";
    const modelo = $("asistente-modelo")?.value.trim().slice(0, 120) ?? "";
    const clave = $("asistente-clave")?.value.trim().slice(0, 300) ?? "";

    if (proveedor === "compatible") {
        if (!/^https?:\/\//i.test(endpoint)) {
            mostrarAviso("El endpoint debe ser una URL http(s) válida.", "error");
            $("asistente-endpoint")?.focus();
            return;
        }
        if (!modelo) {
            mostrarAviso("Indica el modelo para el proveedor externo.", "error");
            $("asistente-modelo")?.focus();
            return;
        }
    }

    const datos = cargarDatos();
    datos.asistente = { proveedor, endpoint, modelo, clave };

    if (!guardarDatos(datos)) {
        mostrarAviso("No se pudo guardar la configuración del asistente.", "error");
        return;
    }

    actualizarCamposAsistente();
    mostrarAviso(
        proveedor === "compatible"
            ? "Asistente configurado. Si la API falla, se usará el motor local."
            : "Asistente local activado.",
        "exito"
    );
}
