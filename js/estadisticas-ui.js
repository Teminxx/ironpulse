// Panel de estadísticas: resumen general con evolución semanal, detalle por
// ejercicio, reparto muscular y seguimiento corporal. Todo se calcula con los
// datos guardados mediante las funciones puras de estadisticas.js.
import { cargarDatos } from "./almacen.js";
import { formatearFecha } from "./fechas.js";
import { GRUPOS, obtenerEjercicio } from "./ejercicios.js";
import {
    CAMPOS_MEDIDA,
    calcularEstadisticasEjercicio,
    calcularEstadisticasGenerales,
    calcularEstadisticasMusculares,
    calcularProgresoCorporal
} from "./estadisticas.js";
import {
    crearGraficoBarras,
    crearGraficoLinea,
    crearTablaDatos,
    formatearFechaCorta
} from "./graficas.js";
import { formatearNumero } from "./ui.js";

let inicializado = false;
let navegar = () => {};
let ejercicioSeleccionado = null;
let semanasMusculares = 4;
let medidaSeleccionada = null;

export function inicializarEstadisticas({ irAPestana = () => {} } = {}) {
    if (inicializado) {
        return;
    }

    const contenido = document.getElementById("contenido-estadisticas");
    if (!contenido) {
        return;
    }

    navegar = irAPestana;

    contenido.addEventListener("change", (evento) => {
        const objetivo = evento.target;
        if (objetivo.id === "estadistica-selector-ejercicio") {
            ejercicioSeleccionado = objetivo.value || null;
            renderizarDetalleEjercicio();
        } else if (objetivo.id === "estadistica-semanas-musculares") {
            semanasMusculares = Number(objetivo.value) || 4;
            renderizarSeccionMuscular();
        } else if (objetivo.id === "estadistica-medida") {
            medidaSeleccionada = objetivo.value || null;
            renderizarDetalleMedida();
        }
    });

    contenido.addEventListener("click", (evento) => {
        const boton = evento.target.closest('button[data-accion="ir-perfil"]');
        if (boton) {
            navegar("perfil");
        }
    });

    inicializado = true;
    renderizarEstadisticas();
}

export function renderizarEstadisticas() {
    const contenido = document.getElementById("contenido-estadisticas");
    if (!contenido) {
        return;
    }

    const datos = cargarDatos();
    const ejerciciosConDatos = obtenerEjerciciosConDatos(datos);

    if (ejercicioSeleccionado && !ejerciciosConDatos.some((item) => item.id === ejercicioSeleccionado)) {
        ejercicioSeleccionado = null;
    }
    if (!ejercicioSeleccionado) {
        ejercicioSeleccionado = ejerciciosConDatos[0]?.id ?? null;
    }

    contenido.replaceChildren(
        crearSeccionGeneral(datos),
        crearSeccionEjercicio(datos, ejerciciosConDatos),
        crearSeccionMuscular(datos),
        crearSeccionCorporal(datos)
    );
}

function obtenerEjerciciosConDatos(datos) {
    const ids = new Set();

    (datos.entrenos ?? []).forEach((entreno) => {
        (entreno.ejercicios ?? []).forEach((ejercicioEntreno) => {
            if (ejercicioEntreno?.ejercicioId) {
                ids.add(ejercicioEntreno.ejercicioId);
            }
        });
    });

    return Array.from(ids)
        .map((id) => obtenerEjercicio(id, datos.ejerciciosPropios ?? []))
        .filter(Boolean)
        .sort((a, b) => (
            GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo)
            || a.nombre.localeCompare(b.nombre, "es")
        ));
}

function crearSeccion(titulo, subtitulo) {
    const seccion = document.createElement("section");
    seccion.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const bloque = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.textContent = titulo;
    bloque.appendChild(h2);
    if (subtitulo) {
        const p = document.createElement("p");
        p.className = "texto-secundario";
        p.textContent = subtitulo;
        bloque.appendChild(p);
    }
    cabecera.appendChild(bloque);
    seccion.appendChild(cabecera);

    return seccion;
}

function crearMetrica(etiqueta, valor, detalle = "") {
    const bloque = document.createElement("div");
    bloque.className = "metrica-estadistica";

    const etiquetaTexto = document.createElement("span");
    etiquetaTexto.className = "metrica-estadistica-etiqueta";
    etiquetaTexto.textContent = etiqueta;

    const valorTexto = document.createElement("strong");
    valorTexto.className = "metrica-estadistica-valor";
    valorTexto.textContent = valor;

    bloque.append(etiquetaTexto, valorTexto);

    if (detalle) {
        const detalleTexto = document.createElement("span");
        detalleTexto.className = "metrica-estadistica-detalle";
        detalleTexto.textContent = detalle;
        bloque.appendChild(detalleTexto);
    }

    return bloque;
}

function crearVacio(texto) {
    const parrafo = document.createElement("p");
    parrafo.className = "texto-vacio";
    parrafo.textContent = texto;
    return parrafo;
}

function crearTituloBloque(texto) {
    const titulo = document.createElement("h3");
    titulo.className = "subtitulo-bloque";
    titulo.textContent = texto;
    return titulo;
}

function formatearDuracion(minutos) {
    const total = Math.max(0, Math.round(Number(minutos) || 0));
    if (total < 60) {
        return `${total} min`;
    }
    const horas = Math.floor(total / 60);
    const resto = total % 60;
    return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

function formatearCambio(valor, unidad, decimales = 1) {
    if (!Number.isFinite(valor) || Math.abs(valor) < 0.05) {
        return "Sin cambios";
    }
    return `${valor > 0 ? "+" : "-"}${formatearNumero(Math.abs(valor), decimales)} ${unidad}`;
}

// ---------------------------------------------------------------------------
// General
// ---------------------------------------------------------------------------

function crearSeccionGeneral(datos) {
    const general = calcularEstadisticasGenerales(datos);
    const seccion = crearSeccion(
        "Resumen general",
        "Calculado con tus entrenamientos guardados. Solo las series efectivas suman volumen y series."
    );

    if (general.totalEntrenos === 0) {
        seccion.appendChild(crearVacio("Aún no hay entrenamientos guardados. Registra tu primera sesión para ver estadísticas."));
        return seccion;
    }

    const metricas = document.createElement("div");
    metricas.className = "cuadricula-metricas-estadisticas";
    metricas.append(
        crearMetrica("Entrenos", String(general.totalEntrenos), `${general.semanasActivas} ${general.semanasActivas === 1 ? "semana activa" : "semanas activas"}`),
        crearMetrica("Series efectivas", String(general.totalSeries), `${general.ejerciciosUnicos} ejercicios distintos`),
        crearMetrica("Volumen total", `${formatearNumero(general.volumenTotal, 0)} kg`, "Peso × repeticiones"),
        crearMetrica("Tiempo entrenado", formatearDuracion(general.tiempoTotalMin), general.promedioDuracionMin ? `Media ${general.promedioDuracionMin} min` : "Sin duración registrada"),
        crearMetrica("Frecuencia", `${formatearNumero(general.frecuenciaSemanalPromedio, 1)} / sem`, `${general.totalEntrenos} sesiones`),
        crearMetrica("Récords", String(general.totalRecords), "Marcas personales"),
        crearMetrica(
            "Racha",
            general.racha.racha === 0 ? "Sin racha" : `${general.racha.racha} ${general.racha.racha === 1 ? "semana" : "semanas"}`,
            `${general.racha.entrenosSemanaActual}/${general.racha.objetivoSemanal} esta semana`
        ),
        crearMetrica(
            "Duración media",
            general.promedioDuracionMin ? `${general.promedioDuracionMin} min` : "—",
            `${general.entrenosConDuracion} sesiones con duración`
        )
    );
    seccion.appendChild(metricas);

    seccion.appendChild(crearTituloBloque("Evolución semanal"));

    const historial = general.historialSemanal;
    const graficaEntrenos = crearGraficoBarras({
        datos: historial.map((semana) => ({
            nombre: formatearFechaCorta(semana.inicio),
            valor: semana.entrenos,
            valorTexto: `${semana.entrenos} ${semana.entrenos === 1 ? "entreno" : "entrenos"}`
        })),
        etiqueta: "Entrenamientos por semana en las últimas 8 semanas"
    });
    if (graficaEntrenos) {
        seccion.appendChild(graficaEntrenos);
    }

    const graficaVolumen = crearGraficoBarras({
        datos: historial.map((semana) => ({
            nombre: formatearFechaCorta(semana.inicio),
            valor: semana.volumen,
            valorTexto: `${formatearNumero(semana.volumen, 0)} kg`
        })),
        etiqueta: "Volumen por semana en las últimas 8 semanas"
    });
    if (graficaVolumen) {
        seccion.appendChild(graficaVolumen);
    }

    const tabla = crearTablaDatos({
        resumen: "Ver datos semanales",
        columnas: ["Semana", "Entrenos", "Volumen"],
        filas: [...historial].reverse().map((semana) => [
            `${formatearFecha(semana.inicio)} - ${formatearFecha(semana.fin)}`,
            String(semana.entrenos),
            `${formatearNumero(semana.volumen, 0)} kg`
        ])
    });
    if (tabla) {
        seccion.appendChild(tabla);
    }

    return seccion;
}

// ---------------------------------------------------------------------------
// Por ejercicio
// ---------------------------------------------------------------------------

function crearSeccionEjercicio(datos, ejerciciosConDatos) {
    const seccion = crearSeccion(
        "Por ejercicio",
        "Historial de fuerza, volumen y mejores marcas de un ejercicio concreto."
    );

    if (ejerciciosConDatos.length === 0) {
        seccion.appendChild(crearVacio("Cuando guardes sesiones con series efectivas podrás analizar cada ejercicio."));
        return seccion;
    }

    const campo = document.createElement("div");
    campo.className = "campo";
    const label = document.createElement("label");
    label.htmlFor = "estadistica-selector-ejercicio";
    label.textContent = "Ejercicio";
    const selector = document.createElement("select");
    selector.id = "estadistica-selector-ejercicio";

    GRUPOS.forEach((grupo) => {
        const delGrupo = ejerciciosConDatos.filter((ejercicio) => ejercicio.grupo === grupo);
        if (delGrupo.length === 0) return;
        const optgroup = document.createElement("optgroup");
        optgroup.label = grupo;
        delGrupo.forEach((ejercicio) => {
            const opcion = document.createElement("option");
            opcion.value = ejercicio.id;
            opcion.textContent = ejercicio.rankeable ? ejercicio.nombre : `${ejercicio.nombre} · No puntúa`;
            optgroup.appendChild(opcion);
        });
        selector.appendChild(optgroup);
    });

    selector.value = ejercicioSeleccionado ?? ejerciciosConDatos[0].id;
    campo.append(label, selector);
    seccion.appendChild(campo);

    const detalle = document.createElement("div");
    detalle.id = "estadistica-detalle-ejercicio";
    detalle.className = "detalle-estadistica";
    seccion.appendChild(detalle);

    // El detalle se pinta tras insertar el contenedor en el DOM.
    queueMicrotask(() => renderizarDetalleEjercicio());
    return seccion;
}

function renderizarDetalleEjercicio() {
    const contenedor = document.getElementById("estadistica-detalle-ejercicio");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();
    if (!ejercicioSeleccionado) {
        contenedor.appendChild(crearVacio("Selecciona un ejercicio."));
        return;
    }

    const datos = cargarDatos();
    const estadisticas = calcularEstadisticasEjercicio(datos, ejercicioSeleccionado);
    if (estadisticas.totalSesiones === 0) {
        contenedor.appendChild(crearVacio("No hay series efectivas registradas para este ejercicio."));
        return;
    }

    const metricas = document.createElement("div");
    metricas.className = "cuadricula-metricas-estadisticas";
    metricas.append(
        crearMetrica("Sesiones", String(estadisticas.totalSesiones), `${estadisticas.totalSeries} series efectivas`),
        crearMetrica("Volumen total", `${formatearNumero(estadisticas.volumenTotal, 0)} kg`),
        crearMetrica("Mejor 1RM estimado", estadisticas.mejorRM ? `${formatearNumero(estadisticas.mejorRM.valor, 1)} kg` : "—", estadisticas.mejorRM ? `${formatearNumero(estadisticas.mejorRM.peso, 1)} kg × ${estadisticas.mejorRM.reps} · ${formatearFecha(estadisticas.mejorRM.fecha)}` : ""),
        crearMetrica("Mejor peso", estadisticas.mejorPeso ? `${formatearNumero(estadisticas.mejorPeso.valor, 1)} kg` : "—", estadisticas.mejorPeso ? formatearFecha(estadisticas.mejorPeso.fecha) : ""),
        crearMetrica("Más repeticiones", estadisticas.mejorReps ? `${estadisticas.mejorReps.valor} reps` : "—", estadisticas.mejorReps ? formatearFecha(estadisticas.mejorReps.fecha) : ""),
        crearMetrica(
            "Cambio de 1RM",
            formatearCambio(estadisticas.cambioRM, "kg"),
            estadisticas.sesiones.length > 1 ? "Primera a última sesión" : "Primer registro"
        )
    );
    contenedor.appendChild(metricas);

    if (!estadisticas.rankeable) {
        const aviso = document.createElement("p");
        aviso.className = "aviso-grafica";
        aviso.textContent = "Este ejercicio no puntúa en rangos; las cifras se muestran solo como referencia.";
        contenedor.appendChild(aviso);
    }

    const figura = document.createElement("div");
    figura.className = "contenedor-grafica";
    const primera = estadisticas.sesiones[0];
    const ultima = estadisticas.sesiones[estadisticas.sesiones.length - 1];
    const grafica = crearGraficoLinea({
        puntos: estadisticas.sesiones.map((sesion) => ({
            fecha: sesion.fecha,
            valor: sesion.rmMaximo,
            detalle: `${formatearNumero(sesion.mejorSerie.peso, 1)} kg × ${sesion.mejorSerie.reps}`
        })),
        etiqueta: `Evolución del 1RM estimado de ${estadisticas.nombre} desde ${formatearFecha(primera.fecha)} hasta ${formatearFecha(ultima.fecha)}. Último valor ${formatearNumero(ultima.rmMaximo, 1)} kilogramos.`,
        color: "acento",
        formatearValor: (valor) => `${formatearNumero(valor, 1)} kg`
    });

    if (grafica) {
        figura.appendChild(grafica);
        contenedor.appendChild(figura);
    }

    if (estadisticas.sesiones.length === 1) {
        const nota = document.createElement("p");
        nota.className = "nota-grafica";
        nota.textContent = "Solo hay un registro. La línea mostrará la evolución con la próxima sesión.";
        contenedor.appendChild(nota);
    }

    const tabla = crearTablaDatos({
        resumen: "Ver sesiones de este ejercicio",
        columnas: ["Fecha", "Mejor serie", "1RM estimado", "Series", "Volumen"],
        filas: [...estadisticas.sesiones].reverse().map((sesion) => [
            formatearFecha(sesion.fecha),
            `${formatearNumero(sesion.mejorSerie.peso, 1)} kg × ${sesion.mejorSerie.reps}`,
            `${formatearNumero(sesion.rmMaximo, 1)} kg`,
            String(sesion.series.length),
            `${formatearNumero(sesion.volumen, 0)} kg`
        ])
    });
    if (tabla) {
        contenedor.appendChild(tabla);
    }
}

// ---------------------------------------------------------------------------
// Muscular
// ---------------------------------------------------------------------------

function crearSeccionMuscular(datos) {
    const seccion = crearSeccion(
        "Reparto muscular",
        "Series efectivas por grupo muscular en la ventana elegida. El calentamiento no cuenta."
    );
    seccion.id = "seccion-estadisticas-muscular";
    renderizarContenidoMuscular(seccion, datos);
    return seccion;
}

function renderizarSeccionMuscular() {
    const seccion = document.getElementById("seccion-estadisticas-muscular");
    if (!seccion) {
        return;
    }
    // Se conserva la cabecera y se reemplaza solo el contenido dinámico.
    seccion.querySelectorAll("[data-dinamico]").forEach((nodo) => nodo.remove());
    renderizarContenidoMuscular(seccion, cargarDatos());
}

function renderizarContenidoMuscular(seccion, datos) {
    const campo = document.createElement("div");
    campo.className = "campo";
    campo.dataset.dinamico = "true";

    const label = document.createElement("label");
    label.htmlFor = "estadistica-semanas-musculares";
    label.textContent = "Ventana de análisis";

    const selector = document.createElement("select");
    selector.id = "estadistica-semanas-musculares";
    [[4, "Últimas 4 semanas"], [8, "Últimas 8 semanas"], [12, "Últimas 12 semanas"]].forEach(([valor, texto]) => {
        const opcion = document.createElement("option");
        opcion.value = String(valor);
        opcion.textContent = texto;
        selector.appendChild(opcion);
    });
    if (![4, 8, 12].includes(semanasMusculares)) {
        semanasMusculares = 4;
    }
    selector.value = String(semanasMusculares);
    campo.append(label, selector);
    seccion.appendChild(campo);

    const musculares = calcularEstadisticasMusculares(datos, { semanas: semanasMusculares });

    if (musculares.totalSeriesVentana === 0) {
        const vacio = crearVacio("No hay series efectivas en la ventana seleccionada.");
        vacio.dataset.dinamico = "true";
        seccion.appendChild(vacio);
        return;
    }

    const prioritarios = new Set(datos.perfil?.gruposPrioritarios ?? []);
    const ordenados = [...musculares.musculos].sort((a, b) => (
        b.seriesVentana - a.seriesVentana || a.musculo.localeCompare(b.musculo, "es")
    ));

    const grafica = crearGraficoBarras({
        datos: ordenados.map((item) => ({
            nombre: prioritarios.has(item.musculo) ? `${item.musculo} ★` : item.musculo,
            valor: item.seriesPorSemana,
            valorTexto: `${formatearNumero(item.seriesPorSemana, 1)} series/sem`,
            detalle: `${item.seriesVentana} en ${semanasMusculares} sem · ${item.distribucionPct} % del total · ${item.seriesSemanaActual} esta semana`
        })),
        etiqueta: `Series efectivas por semana y grupo muscular en las últimas ${semanasMusculares} semanas`
    });

    if (grafica) {
        grafica.dataset.dinamico = "true";
        seccion.appendChild(grafica);
    }

    const nota = document.createElement("p");
    nota.className = "nota-grafica";
    nota.dataset.dinamico = "true";
    nota.textContent = `Total: ${musculares.totalSeriesVentana} series efectivas. ★ = grupo prioritario de tu perfil. La distribución es orientativa.`;
    seccion.appendChild(nota);

    const tabla = crearTablaDatos({
        resumen: "Ver datos musculares",
        columnas: ["Músculo", "Series ventana", "Series/semana", "Esta semana", "Distribución"],
        filas: ordenados.map((item) => [
            item.musculo,
            String(item.seriesVentana),
            formatearNumero(item.seriesPorSemana, 1),
            String(item.seriesSemanaActual),
            `${item.distribucionPct} %`
        ])
    });
    if (tabla) {
        tabla.dataset.dinamico = "true";
        seccion.appendChild(tabla);
    }
}

// ---------------------------------------------------------------------------
// Corporal
// ---------------------------------------------------------------------------

function crearSeccionCorporal(datos) {
    const progreso = calcularProgresoCorporal(datos);
    const seccion = crearSeccion(
        "Seguimiento corporal",
        "Peso, medidas y fotos de progreso guardados en este dispositivo."
    );

    const metricas = document.createElement("div");
    metricas.className = "cuadricula-metricas-estadisticas";
    metricas.append(
        crearMetrica(
            "Peso actual",
            progreso.pesoActual === null ? "—" : `${formatearNumero(progreso.pesoActual, 1)} kg`,
            progreso.pesos.length > 0 ? `${progreso.pesos.length} ${progreso.pesos.length === 1 ? "registro" : "registros"}` : "Sin registros"
        ),
        crearMetrica(
            "Último cambio de peso",
            progreso.pesos.length > 1 ? formatearCambio(progreso.cambioPeso, "kg") : "—",
            progreso.pesos.length > 1 ? "Respecto al registro anterior" : "Hacen falta dos registros"
        ),
        crearMetrica(
            "Cambio total",
            progreso.pesos.length > 1 ? formatearCambio(progreso.cambioPesoTotal, "kg") : "—",
            progreso.pesos.length > 1 ? "Primer a último registro" : "Hacen falta dos registros"
        ),
        crearMetrica(
            "Últimas medidas",
            progreso.ultimaFechaMedida ? formatearFecha(progreso.ultimaFechaMedida) : "—",
            progreso.medidas.length > 0 ? `${progreso.medidas.length} ${progreso.medidas.length === 1 ? "registro" : "registros"}` : "Sin medidas"
        ),
        crearMetrica(
            "Fotos de progreso",
            String(progreso.totalFotos),
            "Privadas en este dispositivo"
        )
    );
    seccion.appendChild(metricas);

    if (progreso.pesos.length === 0 && progreso.medidas.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Todavía no hay datos corporales. Añade tu peso y medidas en Perfil para ver su evolución.";
        seccion.appendChild(vacio);

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-secundario boton-ancho";
        boton.dataset.accion = "ir-perfil";
        boton.textContent = "Ir a Perfil";
        seccion.appendChild(boton);
        return seccion;
    }

    if (progreso.pesos.length > 0) {
        seccion.appendChild(crearTituloBloque("Evolución del peso"));
        const figura = document.createElement("div");
        figura.className = "contenedor-grafica";
        const primera = progreso.pesos[0];
        const ultima = progreso.pesos[progreso.pesos.length - 1];
        const grafica = crearGraficoLinea({
            puntos: progreso.pesos,
            etiqueta: `Evolución del peso corporal desde ${formatearFecha(primera.fecha)} hasta ${formatearFecha(ultima.fecha)}. Peso actual ${formatearNumero(progreso.pesoActual, 1)} kilogramos.`,
            color: "naranja",
            formatearValor: (valor) => `${formatearNumero(valor, 1)} kg`
        });
        if (grafica) {
            figura.appendChild(grafica);
            seccion.appendChild(figura);
        }
        if (progreso.pesos.length === 1) {
            const nota = document.createElement("p");
            nota.className = "nota-grafica";
            nota.textContent = "Solo hay un registro de peso. La línea mostrará la evolución con el próximo registro.";
            seccion.appendChild(nota);
        }
        const tablaPeso = crearTablaDatos({
            resumen: "Ver registros de peso",
            columnas: ["Fecha", "Peso"],
            filas: [...progreso.pesos].reverse().map((punto) => [
                formatearFecha(punto.fecha),
                `${formatearNumero(punto.valor, 1)} kg`
            ])
        });
        if (tablaPeso) {
            seccion.appendChild(tablaPeso);
        }
    }

    if (progreso.medidas.length > 0) {
        seccion.appendChild(crearTituloBloque("Medidas corporales"));

        const ultima = progreso.ultimaMedida;
        const deltas = progreso.deltasMedida;
        const metricasMedidas = document.createElement("div");
        metricasMedidas.className = "cuadricula-metricas-estadisticas";

        CAMPOS_MEDIDA.forEach((campo) => {
            const valor = Number(ultima?.[campo.clave]);
            if (!Number.isFinite(valor)) {
                return;
            }
            const delta = deltas[campo.clave];
            metricasMedidas.appendChild(crearMetrica(
                campo.nombre,
                `${formatearNumero(valor, 1)} cm`,
                delta === null || delta === undefined ? "Sin comparativa previa" : `${formatearCambio(delta, "cm")} vs. medición anterior`
            ));
        });
        seccion.appendChild(metricasMedidas);

        const camposConDatos = CAMPOS_MEDIDA.filter((campo) => (
            progreso.medidas.some((registro) => Number.isFinite(Number(registro[campo.clave])))
        ));

        if (camposConDatos.length > 0) {
            if (!medidaSeleccionada || !camposConDatos.some((campo) => campo.clave === medidaSeleccionada)) {
                medidaSeleccionada = camposConDatos[0].clave;
            }

            const campo = document.createElement("div");
            campo.className = "campo";
            const label = document.createElement("label");
            label.htmlFor = "estadistica-medida";
            label.textContent = "Medida a representar";
            const selector = document.createElement("select");
            selector.id = "estadistica-medida";
            camposConDatos.forEach((item) => {
                const opcion = document.createElement("option");
                opcion.value = item.clave;
                opcion.textContent = item.nombre;
                selector.appendChild(opcion);
            });
            selector.value = medidaSeleccionada;
            campo.append(label, selector);
            seccion.appendChild(campo);

            const detalle = document.createElement("div");
            detalle.id = "estadistica-detalle-medida";
            detalle.className = "detalle-estadistica";
            seccion.appendChild(detalle);
            queueMicrotask(() => renderizarDetalleMedida());
        }

        const columnas = ["Fecha", ...CAMPOS_MEDIDA.map((campo) => campo.nombre)];
        const tablaMedidas = crearTablaDatos({
            resumen: "Ver todas las medidas",
            columnas,
            filas: [...progreso.medidas].reverse().map((registro) => [
                formatearFecha(registro.fecha),
                ...CAMPOS_MEDIDA.map((campo) => (
                    Number.isFinite(Number(registro[campo.clave]))
                        ? `${formatearNumero(registro[campo.clave], 1)} cm`
                        : "—"
                ))
            ])
        });
        if (tablaMedidas) {
            seccion.appendChild(tablaMedidas);
        }
    }

    return seccion;
}

function renderizarDetalleMedida() {
    const contenedor = document.getElementById("estadistica-detalle-medida");
    if (!contenedor || !medidaSeleccionada) {
        return;
    }

    const datos = cargarDatos();
    const progreso = calcularProgresoCorporal(datos);
    const campo = CAMPOS_MEDIDA.find((item) => item.clave === medidaSeleccionada);
    if (!campo) {
        contenedor.replaceChildren();
        return;
    }

    const puntos = progreso.medidas
        .filter((registro) => Number.isFinite(Number(registro[campo.clave])))
        .map((registro) => ({ fecha: registro.fecha, valor: Number(registro[campo.clave]) }));

    contenedor.replaceChildren();

    if (puntos.length === 0) {
        contenedor.appendChild(crearVacio("No hay datos para esta medida."));
        return;
    }

    const figura = document.createElement("div");
    figura.className = "contenedor-grafica";
    const primera = puntos[0];
    const ultima = puntos[puntos.length - 1];
    const grafica = crearGraficoLinea({
        puntos,
        etiqueta: `Evolución de ${campo.nombre.toLowerCase()} desde ${formatearFecha(primera.fecha)} hasta ${formatearFecha(ultima.fecha)}. Último valor ${formatearNumero(ultima.valor, 1)} centímetros.`,
        color: "azul",
        formatearValor: (valor) => `${formatearNumero(valor, 1)} cm`
    });
    if (grafica) {
        figura.appendChild(grafica);
        contenedor.appendChild(figura);
    }

    if (puntos.length === 1) {
        const nota = document.createElement("p");
        nota.className = "nota-grafica";
        nota.textContent = "Solo hay una medición de esta zona. La línea mostrará la evolución con la próxima.";
        contenedor.appendChild(nota);
    }
}
