// Cálculo de rangos, mejores marcas, récords personales, XP y rachas.
// La lógica de cálculo no toca el DOM: recibe entrenos y ajustes y devuelve datos.
import { cargarDatos } from "./almacen.js";
import {
    BIBLIOTECA_EJERCICIOS,
    GRUPOS,
    GRUPOS_MUSCULARES_RANGO,
    MUSCULO_POR_GRUPO
} from "./ejercicios.js";
import {
    RANGOS,
    calcular1RMEstimado,
    calcularRangoPorPuntuacion,
    calcularRangoPorRatio,
    obtenerUmbrales
} from "./estandares.js";
import { calcularResumenXP } from "./xp.js";
import { calcularRachas } from "./rachas.js";
import { formatearNumero } from "./ui.js";

const MAXIMO_EJERCICIOS_POR_GRUPO = 3;
const CLAVE_INSTANTANEA_RANGOS = "ironpulse.rangos";
const NS_SVG = "http://www.w3.org/2000/svg";

// Colores por familia de rango para el mapa corporal (familias 0..8).
const COLORES_FAMILIA = Object.freeze([
    "#8d8d99",
    "#c9803f",
    "#b8c2cf",
    "#f2c14e",
    "#e8456b",
    "#2fd08a",
    "#5cc8ff",
    "#b07cff",
    "#f6e27a"
]);

let rangosInicializados = false;
let navegar = () => {};

function ordenarEntrenosAscendente(entrenos) {
    return entrenos
        .map((entreno, indice) => ({ entreno, indice }))
        .sort((a, b) => (
            a.entreno.fecha.localeCompare(b.entreno.fecha) || a.indice - b.indice
        ));
}

export function obtenerMejorSerie(series) {
    if (!Array.isArray(series) || series.length === 0) {
        return null;
    }

    return series.reduce((mejor, serie) => {
        if (serie?.tipo === "calentamiento") {
            return mejor;
        }

        const peso = Number(serie?.peso);
        const reps = Number(serie?.reps);

        if (!Number.isFinite(peso) || peso <= 0 || !Number.isInteger(reps) || reps < 1) {
            return mejor;
        }

        const rm = calcular1RMEstimado(peso, reps);
        const candidata = { peso, reps, rm };

        if (!mejor || rm > mejor.rm) {
            return candidata;
        }

        return mejor;
    }, null);
}

export function calcularMejoresPorEjercicio(entrenos) {
    const mejores = new Map();

    if (!Array.isArray(entrenos)) {
        return mejores;
    }

    entrenos.forEach((entreno) => {
        if (!entreno || !Array.isArray(entreno.ejercicios)) {
            return;
        }

        entreno.ejercicios.forEach((ejercicio) => {
            if (!ejercicio || typeof ejercicio.ejercicioId !== "string") {
                return;
            }

            const mejorSerie = obtenerMejorSerie(ejercicio.series);

            if (!mejorSerie) {
                return;
            }

            const actual = mejores.get(ejercicio.ejercicioId);

            if (!actual || mejorSerie.rm > actual.rm) {
                mejores.set(ejercicio.ejercicioId, {
                    ...mejorSerie,
                    fecha: entreno.fecha,
                    entrenoId: entreno.id
                });
            }
        });
    });

    return mejores;
}

// Un entreno marca récord cuando su mejor serie supera el mejor 1RM anterior del
// ejercicio. La primera marca registrada también cuenta como récord personal.
export function calcularMapaRecords(entrenos) {
    const records = new Map();

    if (!Array.isArray(entrenos)) {
        return records;
    }

    const mejoresPrevios = new Map();

    ordenarEntrenosAscendente(entrenos).forEach(({ entreno }) => {
        if (!entreno || !Array.isArray(entreno.ejercicios)) {
            return;
        }

        const recordsDelEntreno = new Set();

        entreno.ejercicios.forEach((ejercicio) => {
            if (!ejercicio || typeof ejercicio.ejercicioId !== "string") {
                return;
            }

            const mejorSerie = obtenerMejorSerie(ejercicio.series);

            if (!mejorSerie) {
                return;
            }

            const mejorPrevio = mejoresPrevios.get(ejercicio.ejercicioId) ?? 0;

            if (mejorSerie.rm > mejorPrevio + 0.000001) {
                recordsDelEntreno.add(ejercicio.ejercicioId);
                mejoresPrevios.set(ejercicio.ejercicioId, mejorSerie.rm);
            }
        });

        if (recordsDelEntreno.size > 0) {
            records.set(entreno.id, recordsDelEntreno);
        }
    });

    return records;
}

export function calcularResumenRangos(entrenos, ajustes) {
    const datosFaltantes = [];
    const sexo = ajustes?.sexo === "masculino" || ajustes?.sexo === "femenino"
        ? ajustes.sexo
        : null;
    const pesoCorporal = Number(ajustes?.pesoCorporal);
    const records = calcularMapaRecords(entrenos);
    const progresoUsuario = calcularResumenXP(entrenos, records);
    const racha = calcularRachas(entrenos, ajustes?.objetivoSemanal ?? 3);

    if (!sexo) {
        datosFaltantes.push("sexo");
    }

    if (!Number.isFinite(pesoCorporal) || pesoCorporal < 30 || pesoCorporal > 300) {
        datosFaltantes.push("peso corporal");
    }

    if (datosFaltantes.length > 0) {
        return {
            datosFaltantes,
            sexo,
            pesoCorporal: null,
            ejercicios: [],
            grupos: [],
            global: null,
            totalRecords: 0,
            progresoUsuario,
            racha
        };
    }

    const mejores = calcularMejoresPorEjercicio(entrenos);

    const ejercicios = BIBLIOTECA_EJERCICIOS
        .filter((ejercicio) => ejercicio.rankeable)
        .map((ejercicio) => {
            const umbrales = obtenerUmbrales(ejercicio.id, sexo);
            const mejor = mejores.get(ejercicio.id) ?? null;
            const objetivoBase = umbrales ? umbrales[1] * pesoCorporal : null;

            if (!mejor || !umbrales) {
                return {
                    ...ejercicio,
                    sinDatos: true,
                    mejor: null,
                    ratio: null,
                    rango: null,
                    umbrales,
                    objetivoBase,
                    advertenciaReps: false
                };
            }

            const ratio = mejor.rm / pesoCorporal;
            const rango = calcularRangoPorRatio(ratio, umbrales);

            return {
                ...ejercicio,
                sinDatos: false,
                mejor,
                ratio,
                rango,
                umbrales,
                objetivoBase,
                advertenciaReps: mejor.reps > 10
            };
        });

    // Grupos musculares agregados (Brazos, Pecho, Espalda, Hombros, Piernas,
    // Core). Cada uno combina sus grupos internos (Bíceps + Tríceps = Brazos).
    const grupos = GRUPOS_MUSCULARES_RANGO.map((nombre) => {
        const gruposInternos = GRUPOS.filter((grupo) => MUSCULO_POR_GRUPO[grupo] === nombre);
        const mejoresDelGrupo = ejercicios
            .filter((ejercicio) => (
                MUSCULO_POR_GRUPO[ejercicio.grupo] === nombre
                && !ejercicio.sinDatos
                && ejercicio.rango
            ))
            .sort((a, b) => b.rango.puntuacion - a.rango.puntuacion)
            .slice(0, MAXIMO_EJERCICIOS_POR_GRUPO);

        if (mejoresDelGrupo.length === 0) {
            return {
                nombre,
                gruposInternos,
                sinDatos: true,
                cantidad: 0,
                puntuacion: null,
                rango: null,
                mejores: []
            };
        }

        const puntuacion = mejoresDelGrupo.reduce(
            (total, ejercicio) => total + ejercicio.rango.puntuacion,
            0
        ) / mejoresDelGrupo.length;

        return {
            nombre,
            gruposInternos,
            sinDatos: false,
            cantidad: mejoresDelGrupo.length,
            puntuacion,
            rango: calcularRangoPorPuntuacion(puntuacion),
            mejores: mejoresDelGrupo
        };
    });

    const gruposConDatos = grupos.filter((grupo) => !grupo.sinDatos);
    const puntuacionGlobal = gruposConDatos.length === 0
        ? null
        : gruposConDatos.reduce((total, grupo) => total + grupo.puntuacion, 0) / gruposConDatos.length;
    const totalRecords = Array.from(records.values()).reduce(
        (total, recordsDelEntreno) => total + recordsDelEntreno.size,
        0
    );

    return {
        datosFaltantes: [],
        sexo,
        pesoCorporal,
        ejercicios,
        grupos,
        global: {
            puntuacion: puntuacionGlobal,
            rango: puntuacionGlobal === null ? null : calcularRangoPorPuntuacion(puntuacionGlobal),
            gruposConDatos: gruposConDatos.length,
            totalGrupos: GRUPOS_MUSCULARES_RANGO.length
        },
        totalRecords,
        progresoUsuario,
        racha
    };
}

export function inicializarRangos({ irAPestana = () => {} } = {}) {
    if (rangosInicializados) {
        return;
    }

    const contenido = document.getElementById("contenido-rangos");

    if (!contenido) {
        return;
    }

    navegar = irAPestana;
    contenido.addEventListener("click", (evento) => {
        const boton = evento.target.closest("button[data-accion]");
        if (!boton) {
            return;
        }

        if (boton.dataset.accion === "ir-ajustes" || boton.dataset.accion === "ir-perfil") {
            navegar("perfil");
        } else if (boton.dataset.accion === "ir-entrenar") {
            navegar("entrenar");
        }
    });

    rangosInicializados = true;
    renderizarRangos();
}

export function renderizarRangos() {
    const contenido = document.getElementById("contenido-rangos");

    if (!contenido) {
        return;
    }

    const datos = cargarDatos();
    const resumen = calcularResumenRangos(datos.entrenos, datos.ajustes);

    contenido.replaceChildren();
    contenido.appendChild(crearTarjetaProgreso(resumen));

    if (resumen.datosFaltantes.length > 0) {
        contenido.appendChild(crearAvisoPerfil(resumen.datosFaltantes));
        return;
    }

    contenido.appendChild(crearTarjetaGlobal(resumen));
    contenido.appendChild(crearSeccionMapaCorporal(resumen));

    const seccionGrupos = document.createElement("section");
    seccionGrupos.className = "seccion-rangos";
    seccionGrupos.setAttribute("aria-labelledby", "titulo-rangos-grupos");

    const tituloGrupos = document.createElement("h2");
    tituloGrupos.id = "titulo-rangos-grupos";
    tituloGrupos.className = "titulo-seccion-rangos";
    tituloGrupos.textContent = "Por grupo muscular";

    const cuadricula = document.createElement("div");
    cuadricula.className = "cuadricula-grupos";
    resumen.grupos.forEach((grupo) => {
        cuadricula.appendChild(crearTarjetaGrupo(grupo));
    });

    seccionGrupos.append(tituloGrupos, cuadricula);
    contenido.appendChild(seccionGrupos);

    const seccionEjercicios = document.createElement("section");
    seccionEjercicios.className = "seccion-rangos";
    seccionEjercicios.setAttribute("aria-labelledby", "titulo-rangos-ejercicios");

    const tituloEjercicios = document.createElement("h2");
    tituloEjercicios.id = "titulo-rangos-ejercicios";
    tituloEjercicios.className = "titulo-seccion-rangos";
    tituloEjercicios.textContent = "Ejercicios que puntúan";

    const nota = document.createElement("p");
    nota.className = "nota-seccion-rangos";
    nota.textContent = "El 1RM se estima con la fórmula de Epley a partir de tu mejor serie histórica.";

    const lista = document.createElement("div");
    lista.className = "lista-rangos-ejercicios";
    resumen.ejercicios.forEach((ejercicio) => {
        lista.appendChild(crearFilaEjercicio(ejercicio));
    });

    seccionEjercicios.append(tituloEjercicios, nota, lista);
    contenido.appendChild(seccionEjercicios);
}

function crearTarjetaProgreso(resumen) {
    const { nivel, total } = resumen.progresoUsuario;
    const { racha, entrenosSemanaActual, objetivoSemanal } = resumen.racha;
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta tarjeta-progreso-usuario";
    tarjeta.setAttribute("aria-labelledby", "titulo-progreso-usuario");

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-progreso-usuario";

    const bloqueNivel = document.createElement("div");
    const etiqueta = document.createElement("p");
    etiqueta.className = "etiqueta-superior";
    etiqueta.textContent = "Tu progreso";

    const titulo = document.createElement("h2");
    titulo.id = "titulo-progreso-usuario";
    titulo.textContent = `Nivel ${nivel.nivel}`;

    bloqueNivel.append(etiqueta, titulo);

    const bloqueXP = document.createElement("p");
    bloqueXP.className = "xp-usuario";
    bloqueXP.textContent = `${total} XP`;

    cabecera.append(bloqueNivel, bloqueXP);
    tarjeta.appendChild(cabecera);

    const textoNivel = document.createElement("p");
    textoNivel.className = "detalle-progreso-usuario";
    textoNivel.textContent = `Te faltan ${nivel.xpFaltante} XP para llegar al nivel ${nivel.nivel + 1}.`;
    tarjeta.appendChild(textoNivel);
    tarjeta.appendChild(crearBarraProgreso(
        nivel.progreso,
        `Progreso al nivel ${nivel.nivel + 1}`
    ));

    const pie = document.createElement("div");
    pie.className = "pie-progreso-usuario";

    const bloqueRacha = document.createElement("span");
    bloqueRacha.textContent = racha === 0
        ? "Sin racha semanal"
        : `Racha: ${racha} ${racha === 1 ? "semana" : "semanas"}`;

    const bloqueSemana = document.createElement("span");
    bloqueSemana.textContent = `Esta semana: ${entrenosSemanaActual}/${objetivoSemanal} entrenamientos`;

    pie.append(bloqueRacha, bloqueSemana);
    tarjeta.appendChild(pie);

    return tarjeta;
}

function crearAvisoPerfil(datosFaltantes) {
    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta tarjeta-perfil-faltante";

    const icono = document.createElement("span");
    icono.className = "icono-aviso";
    icono.setAttribute("aria-hidden", "true");
    icono.textContent = "!";

    const texto = document.createElement("div");
    texto.className = "contenido-perfil-faltante";

    const titulo = document.createElement("h2");
    titulo.textContent = "Completa tu perfil";

    const descripcion = document.createElement("p");
    const lista = datosFaltantes.length === 1
        ? datosFaltantes[0]
        : `${datosFaltantes.slice(0, -1).join(", ")} y ${datosFaltantes.at(-1)}`;
    descripcion.textContent = `Para calcular tus rangos necesitamos tu ${lista}. Sin estos datos no se puede comparar tu fuerza con tu peso corporal.`;

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-primario boton-ancho";
    boton.dataset.accion = "ir-perfil";
    boton.textContent = "Ir a Perfil";

    texto.append(titulo, descripcion, boton);
    tarjeta.append(icono, texto);
    return tarjeta;
}

function textoProgresoRango(rango) {
    if (rango.indice >= RANGOS.length - 1) {
        return "Rango máximo alcanzado.";
    }

    return `Siguiente rango: ${RANGOS[rango.indice + 1].nombre}.`;
}

function crearTarjetaGlobal(resumen) {
    const { global } = resumen;
    const tieneDatos = Boolean(global.rango);
    const rango = global.rango;

    const tarjeta = document.createElement("section");
    tarjeta.className = "tarjeta tarjeta-rango-global";
    if (rango) {
        tarjeta.classList.add(rango.rango.clase);
    }

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-rango-global";

    const bloqueNivel = document.createElement("div");
    const etiqueta = document.createElement("p");
    etiqueta.className = "etiqueta-superior";
    etiqueta.textContent = "Rango global";

    const nombreRango = document.createElement("h2");
    nombreRango.className = "nombre-rango-global";
    nombreRango.textContent = rango?.rango.nombre ?? "Sin datos";

    const detalle = document.createElement("p");
    detalle.className = "detalle-rango-global";
    detalle.textContent = tieneDatos
        ? `Media de ${global.gruposConDatos} ${global.gruposConDatos === 1 ? "grupo con datos" : "grupos con datos"}.`
        : "Registra series en ejercicios que puntúan para empezar.";

    bloqueNivel.append(etiqueta, nombreRango, detalle);
    cabecera.appendChild(bloqueNivel);
    tarjeta.appendChild(cabecera);

    if (rango) {
        const siguiente = document.createElement("p");
        siguiente.className = "siguiente-rango";
        siguiente.textContent = textoProgresoRango(rango);
        tarjeta.append(
            siguiente,
            crearBarraProgreso(rango.progreso, `Progreso del rango global ${rango.rango.nombre}`)
        );
    }

    const pie = document.createElement("div");
    pie.className = "pie-rango-global";

    const grupos = document.createElement("span");
    grupos.textContent = `${global.gruposConDatos} de ${global.totalGrupos} grupos con datos`;

    const records = document.createElement("span");
    records.textContent = `${resumen.totalRecords} ${resumen.totalRecords === 1 ? "récord personal" : "récords personales"}`;

    pie.append(grupos, records);
    tarjeta.appendChild(pie);

    if (!tieneDatos) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton boton-secundario boton-ancho boton-empezar-rangos";
        boton.dataset.accion = "ir-entrenar";
        boton.textContent = "Registrar un entrenamiento";
        tarjeta.appendChild(boton);
    } else {
        const peso = document.createElement("p");
        peso.className = "nota-peso-rango";
        peso.textContent = `Calculado con un peso corporal de ${formatearNumero(resumen.pesoCorporal, 1)} kg.`;
        tarjeta.appendChild(peso);
    }

    return tarjeta;
}

function crearTarjetaGrupo(grupo) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta tarjeta-rango-grupo";
    if (grupo.rango) {
        tarjeta.classList.add(grupo.rango.rango.clase);
    }

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-rango-grupo";

    const nombre = document.createElement("h3");
    nombre.textContent = grupo.nombre;

    const etiqueta = document.createElement("span");
    etiqueta.className = "etiqueta-nivel";
    if (grupo.rango) {
        etiqueta.classList.add(grupo.rango.rango.clase);
        etiqueta.textContent = grupo.rango.rango.nombre;
    } else {
        etiqueta.classList.add("nivel-vacio");
        etiqueta.textContent = "Sin datos";
    }

    cabecera.append(nombre, etiqueta);
    tarjeta.appendChild(cabecera);

    if (!grupo.sinDatos) {
        const detalle = document.createElement("p");
        detalle.className = "detalle-rango-grupo";
        const internos = Array.isArray(grupo.gruposInternos) && grupo.gruposInternos.length > 0
            ? ` (${grupo.gruposInternos.join(" + ")})`
            : "";
        detalle.textContent = `Media de tus ${grupo.cantidad} ${grupo.cantidad === 1 ? "mejor ejercicio" : "mejores ejercicios"}${internos}.`;

        const siguiente = document.createElement("p");
        siguiente.className = "siguiente-rango";
        siguiente.textContent = textoProgresoRango(grupo.rango);

        tarjeta.append(
            detalle,
            siguiente,
            crearBarraProgreso(
                grupo.rango.progreso,
                `Progreso del grupo ${grupo.nombre} en el rango ${grupo.rango.rango.nombre}`
            )
        );
    } else {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio";
        vacio.textContent = "Todavía no hay marcas en este grupo.";
        tarjeta.appendChild(vacio);
    }

    return tarjeta;
}

function crearFilaEjercicio(ejercicio) {
    const fila = document.createElement("article");
    fila.className = "fila-rango";
    if (ejercicio.rango) {
        fila.classList.add(ejercicio.rango.rango.clase);
    }

    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-fila-rango";

    const bloqueNombre = document.createElement("div");
    bloqueNombre.className = "nombre-fila-rango";

    const nombre = document.createElement("h3");
    nombre.textContent = ejercicio.nombre;

    const grupo = document.createElement("span");
    grupo.className = "etiqueta-grupo";
    grupo.textContent = ejercicio.grupo;

    bloqueNombre.append(nombre, grupo);

    const etiquetaNivel = document.createElement("span");
    etiquetaNivel.className = "etiqueta-nivel";

    if (ejercicio.rango) {
        etiquetaNivel.classList.add(ejercicio.rango.rango.clase);
        etiquetaNivel.textContent = ejercicio.rango.rango.nombre;
    } else {
        etiquetaNivel.classList.add("nivel-vacio");
        etiquetaNivel.textContent = "Sin datos";
    }

    cabecera.append(bloqueNombre, etiquetaNivel);
    fila.appendChild(cabecera);

    if (!ejercicio.sinDatos) {
        const datos = document.createElement("div");
        datos.className = "datos-fila-rango";

        datos.append(
            crearDatoRango("1RM", `${formatearNumero(ejercicio.mejor.rm, 1)} kg`),
            crearDatoRango("Mejor serie", `${formatearNumero(ejercicio.mejor.peso, 1)}×${ejercicio.mejor.reps}`)
        );

        const progreso = document.createElement("div");
        progreso.className = "progreso-fila-rango";

        const textos = document.createElement("div");
        textos.className = "textos-progreso-rango";

        const direccion = document.createElement("span");
        direccion.textContent = textoProgresoRango(ejercicio.rango);

        textos.append(direccion);
        progreso.append(
            textos,
            crearBarraProgreso(
                ejercicio.rango.progreso,
                `Progreso de ${ejercicio.nombre} en el rango ${ejercicio.rango.rango.nombre}`
            )
        );

        fila.append(datos, progreso);

        if (ejercicio.advertenciaReps) {
            const aviso = document.createElement("p");
            aviso.className = "aviso-reps";
            aviso.textContent = "Estimación poco fiable: usa series de 3 a 8 repeticiones.";
            fila.appendChild(aviso);
        }
    } else {
        const vacio = document.createElement("p");
        vacio.className = "texto-vacio texto-vacio-rango";
        const objetivo = ejercicio.objetivoBase === null
            ? "Sin datos disponibles."
            : `Primer objetivo: ${formatearNumero(ejercicio.objetivoBase, 1)} kg.`;
        vacio.textContent = `Sin registros todavía. ${objetivo}`;
        fila.appendChild(vacio);
    }

    return fila;
}

function crearDatoRango(etiqueta, valor) {
    const bloque = document.createElement("div");
    bloque.className = "dato-rango";

    const textoEtiqueta = document.createElement("span");
    textoEtiqueta.textContent = etiqueta;

    const textoValor = document.createElement("strong");
    textoValor.textContent = valor;

    bloque.append(textoEtiqueta, textoValor);
    return bloque;
}

function crearBarraProgreso(progreso, etiqueta) {
    const porcentaje = Math.round(Math.min(1, Math.max(0, progreso)) * 100);

    const barra = document.createElement("div");
    barra.className = "barra-progreso";
    barra.setAttribute("role", "progressbar");
    barra.setAttribute("aria-valuemin", "0");
    barra.setAttribute("aria-valuemax", "100");
    barra.setAttribute("aria-valuenow", String(porcentaje));
    barra.setAttribute("aria-label", etiqueta);

    const relleno = document.createElement("span");
    relleno.className = "barra-progreso-relleno";
    relleno.style.width = `${porcentaje}%`;

    barra.appendChild(relleno);
    return barra;
}

// ---------------------------------------------------------------------------
// Avisos de subida de rango
// ---------------------------------------------------------------------------

function crearInstantaneaRangos(resumen) {
    if (!resumen || resumen.datosFaltantes.length > 0) {
        return null;
    }

    const grupos = {};
    resumen.grupos.forEach((grupo) => {
        if (grupo.rango) {
            grupos[grupo.nombre] = {
                indice: grupo.rango.indice,
                nombre: grupo.rango.rango.nombre,
                familia: grupo.rango.rango.familia
            };
        }
    });

    return {
        version: 1,
        global: resumen.global?.rango
            ? {
                indice: resumen.global.rango.indice,
                nombre: resumen.global.rango.rango.nombre,
                familia: resumen.global.rango.rango.familia
            }
            : null,
        grupos
    };
}

function leerInstantaneaRangos() {
    try {
        const texto = localStorage.getItem(CLAVE_INSTANTANEA_RANGOS);
        if (!texto) {
            return null;
        }
        const valor = JSON.parse(texto);
        return valor && valor.version === 1 ? valor : null;
    } catch (error) {
        console.warn("No se pudo leer la instantánea de rangos.", error);
        return null;
    }
}

function guardarInstantaneaRangos(instantanea) {
    try {
        if (instantanea) {
            localStorage.setItem(CLAVE_INSTANTANEA_RANGOS, JSON.stringify(instantanea));
        } else {
            localStorage.removeItem(CLAVE_INSTANTANEA_RANGOS);
        }
    } catch (error) {
        console.warn("No se pudo guardar la instantánea de rangos.", error);
    }
}

// Compara dos instantáneas y devuelve las subidas de índice (global y por
// músculo). Es una función pura para poder probarla sin navegador.
export function compararInstantaneasRangos(anterior, nueva) {
    if (!anterior || !nueva || anterior.version !== 1 || nueva.version !== 1) {
        return [];
    }

    const subidas = [];

    if (anterior.global && nueva.global && nueva.global.indice > anterior.global.indice) {
        subidas.push({
            tipo: "global",
            nombre: "Rango global",
            anterior: anterior.global,
            nuevo: nueva.global
        });
    }

    GRUPOS_MUSCULARES_RANGO.forEach((musculo) => {
        const antes = anterior.grupos?.[musculo] ?? null;
        const despues = nueva.grupos?.[musculo] ?? null;
        if (antes && despues && despues.indice > antes.indice) {
            subidas.push({
                tipo: "muscular",
                nombre: musculo,
                anterior: antes,
                nuevo: despues
            });
        }
    });

    return subidas;
}

// Se llama después de guardar un entrenamiento. Actualiza la instantánea y
// devuelve las subidas de rango producidas. La primera vez solo guarda la
// referencia, sin avisos.
export function comprobarSubidasRango(datos = cargarDatos()) {
    const resumen = calcularResumenRangos(datos.entrenos, datos.ajustes);
    if (resumen.datosFaltantes.length > 0) {
        return [];
    }

    const nueva = crearInstantaneaRangos(resumen);
    const anterior = leerInstantaneaRangos();
    guardarInstantaneaRangos(nueva);

    if (!anterior) {
        return [];
    }

    return compararInstantaneasRangos(anterior, nueva);
}

export function reiniciarInstantaneaRangos() {
    guardarInstantaneaRangos(null);
}

// ---------------------------------------------------------------------------
// Mapa corporal coloreado por rango muscular
// ---------------------------------------------------------------------------

function colorDeGrupo(grupo) {
    if (!grupo || !grupo.rango) {
        return "#2a2a36";
    }

    const familia = Math.floor(grupo.rango.indice / 3);
    return COLORES_FAMILIA[Math.min(COLORES_FAMILIA.length - 1, familia)] ?? COLORES_FAMILIA[0];
}

function crearZonaMapa(etiqueta, musculo, grupo, geometria) {
    const color = colorDeGrupo(grupo);
    const nombreRango = grupo?.rango?.rango?.nombre ?? "Sin datos";

    const zona = document.createElementNS(NS_SVG, "g");
    zona.setAttribute("class", "zona-mapa");
    if (musculo) {
        zona.setAttribute("data-musculo", musculo);
    }

    const titulo = document.createElementNS(NS_SVG, "title");
    titulo.textContent = `${etiqueta}: ${nombreRango}`;
    zona.appendChild(titulo);

    const forma = document.createElementNS(NS_SVG, geometria.forma);
    Object.entries(geometria.atributos).forEach(([clave, valor]) => {
        forma.setAttribute(clave, String(valor));
    });
    forma.setAttribute("fill", color);
    forma.setAttribute("class", "mapa-forma");
    zona.appendChild(forma);

    if (geometria.texto) {
        const texto = document.createElementNS(NS_SVG, "text");
        texto.setAttribute("x", String(geometria.texto.x));
        texto.setAttribute("y", String(geometria.texto.y));
        texto.setAttribute("text-anchor", "middle");
        texto.setAttribute("class", "mapa-etiqueta");
        texto.textContent = etiqueta;
        zona.appendChild(texto);
    }

    return zona;
}

function crearSiluetaMapa(vista, porMusculo) {
    const svg = document.createElementNS(NS_SVG, "svg");
    svg.setAttribute("viewBox", "0 0 200 330");
    svg.setAttribute("class", "mapa-cuerpo-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", vista === "frontal"
        ? "Mapa corporal frontal coloreado según el rango de pecho, hombros, brazos, core y piernas"
        : "Mapa corporal posterior coloreado según el rango de espalda, hombros, brazos y piernas");

    const base = (atributos) => {
        const el = document.createElementNS(NS_SVG, atributos.forma);
        Object.entries(atributos.atributos ?? atributos).forEach(([clave, valor]) => {
            if (clave === "forma") return;
            el.setAttribute(clave, String(valor));
        });
        return el;
    };

    // Cabeza y cuello (neutros, no puntúan).
    svg.appendChild(base({ forma: "circle", cx: 100, cy: 26, r: 16, class: "mapa-neutro" }));
    svg.appendChild(base({ forma: "rect", x: 92, y: 40, width: 16, height: 14, rx: 5, class: "mapa-neutro" }));

    const tiene = (musculo) => porMusculo.has(musculo);

    if (vista === "frontal") {
        if (tiene("Hombros")) {
            svg.appendChild(crearZonaMapa("Hombros", "Hombros", porMusculo.get("Hombros"), {
                forma: "rect", atributos: { x: 50, y: 58, width: 24, height: 22, rx: 9 }
            }));
            svg.appendChild(crearZonaMapa("Hombros", "Hombros", porMusculo.get("Hombros"), {
                forma: "rect", atributos: { x: 126, y: 58, width: 24, height: 22, rx: 9 }
            }));
        }
        if (tiene("Pecho")) {
            svg.appendChild(crearZonaMapa("Pecho", "Pecho", porMusculo.get("Pecho"), {
                forma: "rect", atributos: { x: 74, y: 62, width: 52, height: 48, rx: 12 },
                texto: { x: 100, y: 91 }
            }));
        }
        if (tiene("Brazos")) {
            [56, 144].forEach((x) => {
                const zona = crearZonaMapa("Brazos", "Brazos", porMusculo.get("Brazos"), {
                    forma: "rect", atributos: { x, y: 86, width: 18, height: 82, rx: 9 }
                });
                svg.appendChild(zona);
            });
        }
        if (tiene("Core")) {
            svg.appendChild(crearZonaMapa("Core", "Core", porMusculo.get("Core"), {
                forma: "rect", atributos: { x: 80, y: 116, width: 40, height: 62, rx: 10 },
                texto: { x: 100, y: 151 }
            }));
        }
        if (tiene("Piernas")) {
            [82, 102].forEach((x) => {
                svg.appendChild(crearZonaMapa("Piernas", "Piernas", porMusculo.get("Piernas"), {
                    forma: "rect", atributos: { x, y: 186, width: 17, height: 108, rx: 8 }
                }));
            });
        }
    } else {
        if (tiene("Hombros")) {
            svg.appendChild(crearZonaMapa("Hombros", "Hombros", porMusculo.get("Hombros"), {
                forma: "rect", atributos: { x: 52, y: 58, width: 22, height: 22, rx: 9 }
            }));
            svg.appendChild(crearZonaMapa("Hombros", "Hombros", porMusculo.get("Hombros"), {
                forma: "rect", atributos: { x: 126, y: 58, width: 22, height: 22, rx: 9 }
            }));
        }
        if (tiene("Espalda")) {
            const espalda = crearZonaMapa("Espalda", "Espalda", porMusculo.get("Espalda"), {
                forma: "rect", atributos: { x: 72, y: 62, width: 56, height: 92, rx: 14 },
                texto: { x: 100, y: 113 }
            });
            svg.appendChild(espalda);
        }
        if (tiene("Brazos")) {
            [56, 144].forEach((x) => {
                svg.appendChild(crearZonaMapa("Brazos", "Brazos", porMusculo.get("Brazos"), {
                    forma: "rect", atributos: { x, y: 86, width: 18, height: 82, rx: 9 }
                }));
            });
        }
        if (tiene("Core")) {
            svg.appendChild(crearZonaMapa("Core", "Core", porMusculo.get("Core"), {
                forma: "rect", atributos: { x: 82, y: 158, width: 36, height: 20, rx: 8 }
            }));
        }
        if (tiene("Piernas")) {
            [82, 102].forEach((x) => {
                svg.appendChild(crearZonaMapa("Piernas", "Piernas", porMusculo.get("Piernas"), {
                    forma: "rect", atributos: { x, y: 186, width: 17, height: 108, rx: 8 }
                }));
            });
        }
    }

    return svg;
}

function crearSeccionMapaCorporal(resumen) {
    const seccion = document.createElement("section");
    seccion.className = "tarjeta seccion-mapa-corporal";
    seccion.setAttribute("aria-labelledby", "titulo-mapa-corporal");

    const titulo = document.createElement("h2");
    titulo.id = "titulo-mapa-corporal";
    titulo.textContent = "Mapa muscular";

    const descripcion = document.createElement("p");
    descripcion.className = "texto-secundario";
    descripcion.textContent = "Cada zona se colorea con el rango de ese grupo muscular. Los colores son orientativos y usan los umbrales internos de la app.";

    const porMusculo = new Map(resumen.grupos.map((grupo) => [grupo.nombre, grupo]));
    const mapas = document.createElement("div");
    mapas.className = "mapa-cuerpo";

    [["frontal", "Vista frontal"], ["posterior", "Vista posterior"]].forEach(([vista, etiqueta]) => {
        const figura = document.createElement("figure");
        figura.className = "mapa-cuerpo-figura";

        const svg = crearSiluetaMapa(vista, porMusculo);
        const caption = document.createElement("figcaption");
        caption.textContent = etiqueta;

        figura.append(svg, caption);
        mapas.appendChild(figura);
    });

    const leyenda = document.createElement("ul");
    leyenda.className = "leyenda-mapa";
    leyenda.setAttribute("aria-label", "Rango por grupo muscular");
    resumen.grupos.forEach((grupo) => {
        const item = document.createElement("li");

        const punto = document.createElement("span");
        punto.className = "leyenda-punto";
        punto.style.background = colorDeGrupo(grupo);

        const texto = document.createElement("span");
        texto.textContent = `${grupo.nombre}: ${grupo.rango?.rango?.nombre ?? "Sin datos"}`;

        item.append(punto, texto);
        leyenda.appendChild(item);
    });

    seccion.append(titulo, descripcion, mapas, leyenda);
    return seccion;
}
