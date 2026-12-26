// Panel de Inicio: saludo, sesión en curso o programada, calendario semanal,
// métricas, resumen muscular, récords recientes y últimas sesiones.
// Todo procede de los datos reales guardados; no hay cifras de ejemplo.
import { cargarDatos } from "./almacen.js";
import { formatearFecha } from "./fechas.js";
import {
    calcularEstadisticasGenerales,
    calcularEstadisticasMusculares,
    crearResumenSemanal
} from "./estadisticas.js";
import { obtenerSiguienteDia } from "./rutinas.js";
import { iniciarSesionDesdeRutina } from "./entrenos.js";
import { formatearNumero, mostrarAviso } from "./ui.js";

const OBJETIVOS = Object.freeze({
    fuerza: "Ganar fuerza",
    hipertrofia: "Ganar masa muscular",
    "perdida-grasa": "Perder grasa",
    resistencia: "Mejorar resistencia",
    salud: "Salud general"
});

const ETIQUETAS_DIA = Object.freeze(["L", "M", "X", "J", "V", "S", "D"]);
const NOMBRES_DIA = Object.freeze(["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]);

let inicializado = false;
let navegar = () => {};

export function inicializarInicio({ irAPestana = () => {} } = {}) {
    if (inicializado) {
        return;
    }

    const panel = document.getElementById("panel-inicio");
    if (!panel) {
        return;
    }

    navegar = irAPestana;
    panel.addEventListener("click", manejarClickInicio);
    inicializado = true;
    renderizarInicio();
}

export function renderizarInicio() {
    const saludo = document.getElementById("inicio-saludo");
    const contenido = document.getElementById("contenido-inicio");
    const sesion = document.getElementById("inicio-sesion");

    if (!saludo || !contenido || !sesion) {
        return;
    }

    const datos = cargarDatos();
    renderizarCabeceraInicio(datos);
    renderizarSesionInicio(datos);
    renderizarContenidoInicio(datos);
}

function renderizarCabeceraInicio(datos) {
    const avatar = document.getElementById("inicio-avatar");
    const saludo = document.getElementById("inicio-saludo");
    const subtitulo = document.getElementById("inicio-subtitulo");
    const perfil = datos.perfil ?? {};
    const nombre = String(perfil.nombre ?? "").trim();

    if (saludo) {
        saludo.textContent = nombre ? `Hola, ${nombre}` : "Hola";
    }

    if (subtitulo) {
        const objetivo = OBJETIVOS[perfil.objetivo] ?? "";
        subtitulo.textContent = objetivo
            ? `Objetivo: ${objetivo}.`
            : "Resumen de tu entrenamiento.";
    }

    if (avatar) {
        avatar.replaceChildren();

        if (typeof perfil.foto === "string" && perfil.foto.startsWith("data:image/")) {
            const imagen = document.createElement("img");
            imagen.src = perfil.foto;
            imagen.alt = "";
            avatar.appendChild(imagen);
        } else {
            avatar.textContent = nombre ? nombre.slice(0, 1).toUpperCase() : "IP";
        }
    }
}

function renderizarSesionInicio(datos) {
    const contenedor = document.getElementById("inicio-sesion");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    const borrador = datos.borrador;
    if (borrador && (borrador.ejercicios.length > 0 || borrador.entrenoId)) {
        const tarjeta = document.createElement("section");
        tarjeta.className = "tarjeta tarjeta-sesion-inicio tarjeta-sesion-activa";

        const etiqueta = document.createElement("p");
        etiqueta.className = "etiqueta-superior";
        etiqueta.textContent = "Sesión en curso";

        const titulo = document.createElement("h2");
        titulo.textContent = borrador.nombreDia
            ? borrador.nombreDia
            : borrador.entrenoId
                ? "Editando un entrenamiento"
                : "Entrenamiento libre";

        const detalle = document.createElement("p");
        detalle.className = "texto-secundario";
        const totalEjercicios = borrador.ejercicios.length;
        detalle.textContent = `${formatearFecha(borrador.fecha)} · ${totalEjercicios} ${totalEjercicios === 1 ? "ejercicio" : "ejercicios"} · Guardado automáticamente en este dispositivo.`;

        const acciones = document.createElement("div");
        acciones.className = "acciones-sesion-inicio";

        const botonContinuar = document.createElement("button");
        botonContinuar.type = "button";
        botonContinuar.className = "boton boton-primario";
        botonContinuar.dataset.accion = "continuar-sesion";
        botonContinuar.textContent = "Continuar sesión";

        acciones.appendChild(botonContinuar);
        tarjeta.append(etiqueta, titulo, detalle, acciones);
        contenedor.appendChild(tarjeta);
        return;
    }

    const rutina = (datos.rutinas ?? []).find((item) => item.id === datos.rutinaActivaId);
    if (!rutina) {
        const tarjeta = document.createElement("section");
        tarjeta.className = "tarjeta tarjeta-sesion-inicio";

        const etiqueta = document.createElement("p");
        etiqueta.className = "etiqueta-superior";
        etiqueta.textContent = "Sin rutina activa";

        const titulo = document.createElement("h2");
        titulo.textContent = "Empieza por una rutina";

        const detalle = document.createElement("p");
        detalle.className = "texto-secundario";
        detalle.textContent = "Crea una rutina, parte de una plantilla o registra una sesión libre. El motor de progresión usará tu historial para recomendar cargas.";

        const acciones = document.createElement("div");
        acciones.className = "acciones-sesion-inicio";

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-primario";
        boton.dataset.accion = "ir-entrenar";
        boton.textContent = "Ir a Entrenar";
        acciones.appendChild(boton);

        tarjeta.append(etiqueta, titulo, detalle, acciones);
        contenedor.appendChild(tarjeta);
        return;
    }

    const siguiente = obtenerSiguienteDia(rutina, datos.entrenos);
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta tarjeta-sesion-inicio";

    const etiqueta = document.createElement("p");
    etiqueta.className = "etiqueta-superior";
    etiqueta.textContent = "Sesión programada";

    const titulo = document.createElement("h2");
    titulo.textContent = rutina.nombre;

    const detalle = document.createElement("p");
    detalle.className = "texto-secundario";

    if (!siguiente || !siguiente.dia) {
        const texto = document.createElement("p");
        texto.className = "texto-secundario";
        texto.textContent = "La rutina activa no tiene días configurados.";
        tarjeta.append(etiqueta, titulo, texto);
        contenedor.appendChild(tarjeta);
        return;
    }

    const dia = siguiente.dia;
    const totalEjercicios = dia.ejercicios.length;
    const seriesTotales = dia.ejercicios.reduce((total, item) => total + (Number(item.series) || 0), 0);
    const prefijo = siguiente.completadoHoy
        ? "Ya completaste una sesión de esta rutina hoy. Siguiente: "
        : "Hoy toca: ";
    detalle.textContent = `${prefijo}${dia.nombre} · ${totalEjercicios} ${totalEjercicios === 1 ? "ejercicio" : "ejercicios"} · ${seriesTotales} ${seriesTotales === 1 ? "serie" : "series"}.`;

    const acciones = document.createElement("div");
    acciones.className = "acciones-sesion-inicio";

    const botonEmpezar = document.createElement("button");
    botonEmpezar.type = "button";
    botonEmpezar.className = "boton boton-primario";
    botonEmpezar.dataset.accion = "iniciar-rutina";
    botonEmpezar.dataset.rutinaId = rutina.id;
    botonEmpezar.dataset.diaId = dia.id;
    botonEmpezar.textContent = "Empezar sesión";
    botonEmpezar.disabled = totalEjercicios === 0;

    const botonVer = document.createElement("button");
    botonVer.type = "button";
    botonVer.className = "boton boton-secundario";
    botonVer.dataset.accion = "ir-entrenar";
    botonVer.textContent = "Ver rutinas";

    acciones.append(botonEmpezar, botonVer);
    tarjeta.append(etiqueta, titulo, detalle, acciones);
    contenedor.appendChild(tarjeta);
}

function renderizarContenidoInicio(datos) {
    const contenedor = document.getElementById("contenido-inicio");
    if (!contenedor) {
        return;
    }

    const general = calcularEstadisticasGenerales(datos);
    const semana = crearResumenSemanal(datos);
    const musculares = calcularEstadisticasMusculares(datos, { semanas: 4 });

    contenedor.replaceChildren();

    if (general.totalEntrenos === 0) {
        contenedor.appendChild(crearTarjetaSinEntrenos());
    }

    contenedor.appendChild(crearTarjetaResumen(datos, general, semana));
    contenedor.appendChild(crearTarjetaCalendario(datos, semana, general));
    contenedor.appendChild(crearTarjetaMusculos(datos, musculares));
    contenedor.appendChild(crearTarjetaRecords(general));
    contenedor.appendChild(crearTarjetaUltimasSesiones(datos, general));
}

function crearTarjetaSinEntrenos() {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta tarjeta-vacia-inicio";

    const titulo = document.createElement("h2");
    titulo.textContent = "Tu progreso empieza con una sesión";

    const texto = document.createElement("p");
    texto.className = "texto-secundario";
    texto.textContent = "Aún no hay entrenamientos guardados. Cuando registres el primero verás aquí tus métricas, calendario, músculos y récords reales.";

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-primario boton-ancho";
    boton.dataset.accion = "ir-entrenar";
    boton.textContent = "Registrar entrenamiento";

    tarjeta.append(titulo, texto, boton);
    return tarjeta;
}

function crearTarjetaResumen(datos, general, semana) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const bloqueTitulo = document.createElement("div");
    const etiqueta = document.createElement("p");
    etiqueta.className = "etiqueta-superior";
    etiqueta.textContent = "Tu resumen";
    const titulo = document.createElement("h2");
    titulo.textContent = "Progreso general";
    bloqueTitulo.append(etiqueta, titulo);
    cabecera.appendChild(bloqueTitulo);
    tarjeta.appendChild(cabecera);

    const racha = general.racha;
    const metricas = document.createElement("div");
    metricas.className = "cuadricula-metricas-inicio";

    metricas.append(
        crearMetrica(
            "Racha semanal",
            racha.racha === 0 ? "Sin racha" : `${racha.racha} ${racha.racha === 1 ? "semana" : "semanas"}`,
            `${racha.entrenosSemanaActual}/${racha.objetivoSemanal} esta semana`
        ),
        crearMetrica(
            "Entrenos",
            String(general.totalEntrenos),
            `${formatearNumero(general.frecuenciaSemanalPromedio, 1)} / semana de media`
        ),
        crearMetrica(
            "Tiempo entrenado",
            formatearDuracion(general.tiempoTotalMin),
            general.promedioDuracionMin ? `Media ${general.promedioDuracionMin} min` : "Sin duraciones registradas"
        ),
        crearMetrica(
            "Volumen total",
            `${formatearNumero(general.volumenTotal, 0)} kg`,
            `${general.totalSeries} series efectivas`
        ),
        crearMetrica(
            "Esta semana",
            `${semana.series} series`,
            `${formatearNumero(semana.volumen, 0)} kg · ${semana.entrenos} ${semana.entrenos === 1 ? "entreno" : "entrenos"}`
        ),
        crearMetrica(
            "Récords",
            String(general.totalRecords),
            `${general.ejerciciosUnicos} ejercicios usados`
        )
    );

    tarjeta.appendChild(metricas);

    const acciones = document.createElement("div");
    acciones.className = "acciones-atajo-inicio";

    [
        ["Ver historial", "historial"],
        ["Progreso", "progreso"],
        ["Estadísticas", "estadisticas"]
    ].forEach(([texto, panel]) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-secundario boton-pequeno";
        boton.dataset.accion = "abrir-panel";
        boton.dataset.panel = panel;
        boton.textContent = texto;
        acciones.appendChild(boton);
    });

    tarjeta.appendChild(acciones);
    return tarjeta;
}

function crearMetrica(etiqueta, valor, detalle) {
    const bloque = document.createElement("div");
    bloque.className = "metrica-inicio";

    const textoEtiqueta = document.createElement("span");
    textoEtiqueta.className = "metrica-inicio-etiqueta";
    textoEtiqueta.textContent = etiqueta;

    const textoValor = document.createElement("strong");
    textoValor.className = "metrica-inicio-valor";
    textoValor.textContent = valor;

    const textoDetalle = document.createElement("span");
    textoDetalle.className = "metrica-inicio-detalle";
    textoDetalle.textContent = detalle;

    bloque.append(textoEtiqueta, textoValor, textoDetalle);
    return bloque;
}

function crearTarjetaCalendario(datos, semana, general) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const bloque = document.createElement("div");
    const titulo = document.createElement("h2");
    titulo.textContent = "Esta semana";
    const subtitulo = document.createElement("p");
    subtitulo.className = "texto-secundario";
    subtitulo.textContent = `${general.racha.entrenosSemanaActual}/${general.racha.objetivoSemanal} entrenos completados · ${semana.series} series · ${formatearNumero(semana.volumen, 0)} kg`;
    bloque.append(titulo, subtitulo);
    cabecera.appendChild(bloque);
    tarjeta.appendChild(cabecera);

    const calendario = document.createElement("div");
    calendario.className = "calendario-semanal";
    calendario.setAttribute("role", "list");
    calendario.setAttribute("aria-label", "Días de la semana actual");

    semana.dias.forEach((dia, indice) => {
        const celda = document.createElement("div");
        celda.className = "dia-calendario";
        celda.setAttribute("role", "listitem");

        if (dia.entrenos > 0) {
            celda.classList.add("completado");
        }
        if (dia.esHoy) {
            celda.classList.add("hoy");
        }
        if (dia.esFuturo) {
            celda.classList.add("futuro");
        }

        const numeroDia = Number(dia.fecha.slice(8, 10));
        const estado = dia.entrenos > 0
            ? `${dia.entrenos} ${dia.entrenos === 1 ? "entreno" : "entrenos"}`
            : dia.esFuturo ? "Pendiente" : "Sin entreno";
        celda.setAttribute(
            "aria-label",
            `${NOMBRES_DIA[indice]} ${numeroDia}: ${estado}${dia.esHoy ? ", hoy" : ""}`
        );

        const letra = document.createElement("span");
        letra.className = "dia-calendario-letra";
        letra.setAttribute("aria-hidden", "true");
        letra.textContent = ETIQUETAS_DIA[indice];

        const numero = document.createElement("span");
        numero.className = "dia-calendario-numero";
        numero.setAttribute("aria-hidden", "true");
        numero.textContent = String(numeroDia);

        const marca = document.createElement("span");
        marca.className = "dia-calendario-marca";
        marca.setAttribute("aria-hidden", "true");
        marca.textContent = dia.entrenos > 0 ? String(dia.entrenos) : "·";

        celda.append(letra, numero, marca);
        calendario.appendChild(celda);
    });

    tarjeta.appendChild(calendario);

    const pie = document.createElement("p");
    pie.className = "pie-calendario";
    pie.textContent = datos.ajustes?.objetivoSemanal
        ? `Objetivo semanal: ${datos.ajustes.objetivoSemanal} entrenos (configurable en Perfil).`
        : "Objetivo semanal configurable en Perfil.";
    tarjeta.appendChild(pie);

    return tarjeta;
}

function crearTarjetaMusculos(datos, musculares) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const bloque = document.createElement("div");
    const titulo = document.createElement("h2");
    titulo.textContent = "Reparto muscular";
    const subtitulo = document.createElement("p");
    subtitulo.className = "texto-secundario";
    subtitulo.textContent = "Series efectivas por músculo en las últimas 4 semanas.";
    bloque.append(titulo, subtitulo);
    cabecera.appendChild(bloque);
    tarjeta.appendChild(cabecera);

    if (musculares.totalSeriesVentana === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Aún no hay series efectivas registradas en las últimas 4 semanas.";
        tarjeta.appendChild(vacio);
        return tarjeta;
    }

    const prioritarios = new Set(datos.perfil?.gruposPrioritarios ?? []);
    const maximo = Math.max(...musculares.musculos.map((item) => item.seriesVentana), 1);
    const lista = document.createElement("div");
    lista.className = "lista-musculos-inicio";

    [...musculares.musculos]
        .sort((a, b) => b.seriesVentana - a.seriesVentana || a.musculo.localeCompare(b.musculo, "es"))
        .forEach((item) => {
            const fila = document.createElement("div");
            fila.className = "fila-musculo-inicio";

            const cabeceraFila = document.createElement("div");
            cabeceraFila.className = "fila-musculo-cabecera";

            const nombre = document.createElement("strong");
            nombre.textContent = item.musculo;

            if (prioritarios.has(item.musculo)) {
                const marca = document.createElement("span");
                marca.className = "etiqueta-prioritario";
                marca.textContent = "Prioritario";
                cabeceraFila.appendChild(nombre);
                cabeceraFila.appendChild(marca);
            } else {
                cabeceraFila.appendChild(nombre);
            }

            const valor = document.createElement("span");
            valor.className = "fila-musculo-valor";
            valor.textContent = `${formatearNumero(item.seriesPorSemana, 1)} series/sem · ${item.distribucionPct} %`;
            cabeceraFila.appendChild(valor);

            const pista = document.createElement("div");
            pista.className = "pista-musculo-inicio";
            pista.setAttribute("aria-hidden", "true");
            const relleno = document.createElement("span");
            relleno.style.width = `${Math.max(4, Math.round((item.seriesVentana / maximo) * 100))}%`;
            pista.appendChild(relleno);

            fila.append(cabeceraFila, pista);
            lista.appendChild(fila);
        });

    tarjeta.appendChild(lista);

    const enlace = document.createElement("button");
    enlace.type = "button";
    enlace.className = "boton boton-texto";
    enlace.dataset.accion = "abrir-panel";
    enlace.dataset.panel = "estadisticas";
    enlace.textContent = "Ver estadísticas musculares";
    tarjeta.appendChild(enlace);

    return tarjeta;
}

function crearTarjetaRecords(general) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const titulo = document.createElement("h2");
    titulo.textContent = "Récords recientes";
    cabecera.appendChild(titulo);
    tarjeta.appendChild(cabecera);

    if (general.prs.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Cuando guardes series efectivas aparecerán aquí tus mejores marcas y récords.";
        tarjeta.appendChild(vacio);
        return tarjeta;
    }

    const lista = document.createElement("div");
    lista.className = "lista-compacta";

    general.prs.slice(0, 5).forEach((pr) => {
        const fila = document.createElement("div");
        fila.className = "fila-compacta fila-record-inicio";

        const bloqueTexto = document.createElement("div");
        const nombre = document.createElement("strong");
        nombre.textContent = pr.nombre;
        const detalle = document.createElement("span");
        detalle.className = "fila-record-detalle";
        detalle.textContent = `${pr.etiqueta} · ${formatearFecha(pr.fecha)}`;
        bloqueTexto.append(nombre, detalle);

        const valor = document.createElement("strong");
        valor.className = "fila-record-valor";
        valor.textContent = formatearValorRecord(pr);

        fila.append(bloqueTexto, valor);
        lista.appendChild(fila);
    });

    tarjeta.appendChild(lista);
    return tarjeta;
}

function formatearValorRecord(pr) {
    if (pr.tipo === "reps") {
        return `${pr.valor} reps`;
    }
    if (pr.tipo === "volumen") {
        return `${formatearNumero(pr.valor, 0)} kg`;
    }
    return `${formatearNumero(pr.valor, 1)} kg`;
}

function crearTarjetaUltimasSesiones(datos, general) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta";

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-tarjeta";
    const titulo = document.createElement("h2");
    titulo.textContent = "Últimas sesiones";
    cabecera.appendChild(titulo);
    tarjeta.appendChild(cabecera);

    if (general.ultimosEntrenos.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Todavía no hay sesiones guardadas.";
        tarjeta.appendChild(vacio);
        return tarjeta;
    }

    const nombresPorId = new Map((datos.entrenos ?? []).map((entreno) => [entreno.id, entreno.nombreDia ?? ""]));
    const lista = document.createElement("div");
    lista.className = "lista-compacta";

    general.ultimosEntrenos.forEach((entreno) => {
        const fila = document.createElement("div");
        fila.className = "fila-compacta fila-sesion-inicio";

        const bloque = document.createElement("div");
        const fecha = document.createElement("strong");
        const nombreDia = nombresPorId.get(entreno.id) ?? "";
        fecha.textContent = nombreDia
            ? `${formatearFecha(entreno.fecha)} · ${nombreDia}`
            : formatearFecha(entreno.fecha);

        const detalle = document.createElement("span");
        detalle.className = "fila-sesion-detalle";
        const partes = [
            `${entreno.totalEjercicios} ${entreno.totalEjercicios === 1 ? "ejercicio" : "ejercicios"}`,
            `${entreno.totalSeries} series`,
            `${formatearNumero(entreno.volumen, 0)} kg`
        ];
        if (entreno.duracionMin) {
            partes.push(`${entreno.duracionMin} min`);
        }
        detalle.textContent = partes.join(" · ");
        bloque.append(fecha, detalle);

        fila.appendChild(bloque);
        lista.appendChild(fila);
    });

    tarjeta.appendChild(lista);

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-texto";
    boton.dataset.accion = "abrir-panel";
    boton.dataset.panel = "historial";
    boton.textContent = "Ver todo el historial";
    tarjeta.appendChild(boton);

    return tarjeta;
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

async function manejarClickInicio(evento) {
    const boton = evento.target.closest("button[data-accion]");
    if (!boton) {
        return;
    }

    const accion = boton.dataset.accion;

    if (accion === "abrir-panel") {
        const panel = boton.dataset.panel;
        if (panel) {
            navegar(panel);
        }
        return;
    }

    if (accion === "ir-entrenar" || accion === "continuar-sesion") {
        navegar("entrenar");
        return;
    }

    if (accion === "iniciar-rutina") {
        const rutinaId = boton.dataset.rutinaId;
        const diaId = boton.dataset.diaId;
        if (!rutinaId || !diaId) {
            return;
        }

        boton.disabled = true;
        const preparada = await iniciarSesionDesdeRutina(rutinaId, diaId);
        boton.disabled = false;

        if (preparada) {
            navegar("entrenar");
        } else {
            mostrarAviso("No se pudo preparar la sesión desde la rutina.", "error");
        }
    }
}
