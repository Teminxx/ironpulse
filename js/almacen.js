// Acceso único a localStorage. Los datos se guardan en un solo objeto versionado.
// Versión 2: añade perfil ampliado, rutinas, medidas, fotos, asistente,
// configuración de progresión y borrador de sesión guiada. La migración desde
// la versión 1 es conservadora: completa campos nuevos sin borrar historial.
import { esFechaISOValida, hoyLocal } from "./fechas.js";
import { esGrupoValido, esEquipamientoValido } from "./ejercicios.js";

export const VERSION_DATOS = 2;
export const CLAVE_DATOS = "ironpulse.datos";

function crearProgresionPorDefecto() {
    return {
        incrementoDefecto: 2.5,
        incrementosPorEjercicio: {},
        variacionEstableKg: 5,
        incrementoEstableKg: 2.5,
        deload: {
            activa: false,
            cadaSemanas: 0,
            reduccionPct: 10
        }
    };
}

function crearAjustesPorDefecto() {
    return {
        sexo: null,
        pesoCorporal: null,
        objetivoSemanal: 3,
        progresion: crearProgresionPorDefecto()
    };
}

function crearPerfilPorDefecto() {
    return {
        nombre: "",
        foto: "",
        alturaCm: null,
        objetivo: "",
        experiencia: "",
        diasDisponibles: [],
        duracionHabitual: 60,
        equipamiento: [],
        lugar: "",
        gruposPrioritarios: [],
        ejerciciosEvitar: [],
        preferencias: "",
        unidades: "kg",
        privacidad: {
            perfilPublico: false,
            compartirEntrenos: false,
            compartirFotos: false,
            permitirSeguidores: false
        }
    };
}

function crearDatosPorDefecto() {
    return {
        version: VERSION_DATOS,
        perfil: crearPerfilPorDefecto(),
        entrenos: [],
        ajustes: crearAjustesPorDefecto(),
        ejerciciosPropios: [],
        borrador: null,
        historialPesoCorporal: [],
        medidasCorporales: [],
        fotosProgreso: [],
        rutinas: [],
        rutinaActivaId: null,
        asistente: {
            proveedor: "local",
            endpoint: "",
            modelo: "",
            clave: ""
        }
    };
}

function esObjeto(valor) {
    return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

function numeroEnRango(valor, minimo, maximo) {
    const numero = Number(valor);
    return Number.isFinite(numero) && numero >= minimo && numero <= maximo
        ? numero
        : null;
}

function textoLimitado(valor, maximo) {
    return typeof valor === "string" ? valor.trim().slice(0, maximo) : "";
}

function normalizarProgresion(valor) {
    const base = crearProgresionPorDefecto();
    const entrada = esObjeto(valor) ? valor : {};
    const incrementoDefecto = numeroEnRango(entrada.incrementoDefecto, 0.5, 20) ?? base.incrementoDefecto;
    const variacionEstableKg = numeroEnRango(entrada.variacionEstableKg, 0.5, 30) ?? base.variacionEstableKg;
    const incrementoEstableKg = numeroEnRango(entrada.incrementoEstableKg, 0.5, 20) ?? base.incrementoEstableKg;
    const incrementos = {};

    if (esObjeto(entrada.incrementosPorEjercicio)) {
        Object.entries(entrada.incrementosPorEjercicio).forEach(([clave, numero]) => {
            const valorIncremento = numeroEnRango(numero, 0.5, 20);
            if (typeof clave === "string" && clave.trim() && valorIncremento !== null) {
                incrementos[clave.slice(0, 80)] = valorIncremento;
            }
        });
    }

    const deloadEntrada = esObjeto(entrada.deload) ? entrada.deload : {};
    const cadaSemanas = Number(deloadEntrada.cadaSemanas);

    return {
        incrementoDefecto,
        incrementosPorEjercicio: incrementos,
        variacionEstableKg,
        incrementoEstableKg,
        deload: {
            activa: Boolean(deloadEntrada.activa),
            cadaSemanas: Number.isInteger(cadaSemanas) && cadaSemanas >= 0 && cadaSemanas <= 52
                ? cadaSemanas
                : 0,
            reduccionPct: numeroEnRango(deloadEntrada.reduccionPct, 5, 50) ?? 10
        }
    };
}

function normalizarAjustes(valor) {
    const ajustes = esObjeto(valor) ? valor : {};
    const sexo = ajustes.sexo === "masculino" || ajustes.sexo === "femenino"
        ? ajustes.sexo
        : null;
    const pesoCorporal = ajustes.pesoCorporal === null || ajustes.pesoCorporal === undefined
        ? null
        : numeroEnRango(ajustes.pesoCorporal, 30, 300);
    const objetivo = Number(ajustes.objetivoSemanal);
    const objetivoSemanal = Number.isInteger(objetivo) && objetivo >= 1 && objetivo <= 7
        ? objetivo
        : 3;

    return {
        sexo,
        pesoCorporal,
        objetivoSemanal,
        progresion: normalizarProgresion(ajustes.progresion)
    };
}

function normalizarPerfil(valor) {
    const base = crearPerfilPorDefecto();
    const entrada = esObjeto(valor) ? valor : {};
    const listaTextos = (dato, maximo, limite = 30) => (
        Array.isArray(dato)
            ? [...new Set(dato.map((item) => textoLimitado(item, maximo)).filter(Boolean))].slice(0, limite)
            : []
    );
    const dias = Array.isArray(entrada.diasDisponibles)
        ? [...new Set(entrada.diasDisponibles.map(Number).filter((dia) => Number.isInteger(dia) && dia >= 1 && dia <= 7))].sort((a, b) => a - b)
        : [];
    const equipamiento = Array.isArray(entrada.equipamiento)
        ? [...new Set(entrada.equipamiento.filter((item) => esEquipamientoValido(item)))]
        : [];
    const privacidad = esObjeto(entrada.privacidad) ? entrada.privacidad : {};
    const foto = typeof entrada.foto === "string" && entrada.foto.startsWith("data:image/") && entrada.foto.length <= 400000
        ? entrada.foto
        : "";

    return {
        nombre: textoLimitado(entrada.nombre, 40),
        foto,
        alturaCm: entrada.alturaCm === null || entrada.alturaCm === undefined
            ? null
            : numeroEnRango(entrada.alturaCm, 100, 250),
        objetivo: textoLimitado(entrada.objetivo, 30),
        experiencia: ["principiante", "intermedio", "avanzado"].includes(entrada.experiencia)
            ? entrada.experiencia
            : "",
        diasDisponibles: dias,
        duracionHabitual: numeroEnRango(entrada.duracionHabitual, 15, 240) ?? base.duracionHabitual,
        equipamiento,
        lugar: textoLimitado(entrada.lugar, 30),
        gruposPrioritarios: listaTextos(entrada.gruposPrioritarios, 20, 7),
        ejerciciosEvitar: listaTextos(entrada.ejerciciosEvitar, 80, 60),
        preferencias: textoLimitado(entrada.preferencias, 500),
        unidades: "kg",
        privacidad: {
            perfilPublico: Boolean(privacidad.perfilPublico),
            compartirEntrenos: Boolean(privacidad.compartirEntrenos),
            compartirFotos: Boolean(privacidad.compartirFotos),
            permitirSeguidores: Boolean(privacidad.permitirSeguidores)
        }
    };
}

function normalizarSeriesGuardadas(series) {
    if (!Array.isArray(series)) {
        return [];
    }

    return series.reduce((resultado, serie) => {
        if (!esObjeto(serie)) {
            return resultado;
        }

        const peso = numeroEnRango(serie.peso, 0.5, 500);
        const reps = Number(serie.reps);

        if (peso === null || !Number.isInteger(reps) || reps < 1 || reps > 30) {
            return resultado;
        }

        const normalizada = { peso, reps };
        const rpe = numeroEnRango(serie.rpe, 1, 10);
        const rir = numeroEnRango(serie.rir, 0, 10);

        if (rpe !== null) normalizada.rpe = rpe;
        if (rir !== null) normalizada.rir = rir;
        if (serie.tipo === "calentamiento") normalizada.tipo = "calentamiento";
        else if (serie.tipo === "efectiva") normalizada.tipo = "efectiva";

        resultado.push(normalizada);
        return resultado;
    }, []);
}

function normalizarEntrenos(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const idsVistos = new Set();

    return valor.reduce((resultado, entreno) => {
        if (!esObjeto(entreno) || typeof entreno.id !== "string" || !entreno.id.trim()) {
            return resultado;
        }

        if (idsVistos.has(entreno.id) || !esFechaISOValida(entreno.fecha)) {
            return resultado;
        }

        const ejercicios = Array.isArray(entreno.ejercicios)
            ? entreno.ejercicios.reduce((lista, ejercicio) => {
                if (!esObjeto(ejercicio) || typeof ejercicio.ejercicioId !== "string") {
                    return lista;
                }

                const series = normalizarSeriesGuardadas(ejercicio.series);
                if (series.length === 0) {
                    return lista;
                }

                const normalizadoEjercicio = { ejercicioId: ejercicio.ejercicioId, series };
                const nota = textoLimitado(ejercicio.nota, 240);
                if (nota) normalizadoEjercicio.nota = nota;
                lista.push(normalizadoEjercicio);
                return lista;
            }, [])
            : [];

        if (ejercicios.length === 0) {
            return resultado;
        }

        const normalizado = {
            id: entreno.id,
            fecha: entreno.fecha,
            ejercicios
        };

        const duracion = Number(entreno.duracionMin);
        if (Number.isFinite(duracion) && duracion > 0 && duracion <= 1440) {
            normalizado.duracionMin = Math.round(duracion);
        }

        if (typeof entreno.rutinaId === "string" && entreno.rutinaId.trim()) {
            normalizado.rutinaId = entreno.rutinaId.slice(0, 80);
        }
        if (typeof entreno.diaId === "string" && entreno.diaId.trim()) {
            normalizado.diaId = entreno.diaId.slice(0, 80);
        }
        if (typeof entreno.nombreDia === "string" && entreno.nombreDia.trim()) {
            normalizado.nombreDia = entreno.nombreDia.slice(0, 60);
        }

        idsVistos.add(entreno.id);
        resultado.push(normalizado);
        return resultado;
    }, []);
}

function normalizarEjerciciosPropios(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const idsVistos = new Set();

    return valor.reduce((resultado, ejercicio) => {
        if (!esObjeto(ejercicio) || typeof ejercicio.id !== "string" || !ejercicio.id.trim()) {
            return resultado;
        }

        const nombre = typeof ejercicio.nombre === "string" ? ejercicio.nombre.trim() : "";

        if (!nombre || idsVistos.has(ejercicio.id) || !esGrupoValido(ejercicio.grupo)) {
            return resultado;
        }

        idsVistos.add(ejercicio.id);
        const normalizado = {
            id: ejercicio.id.slice(0, 80),
            nombre: nombre.slice(0, 50),
            grupo: ejercicio.grupo,
            rankeable: false
        };
        const descripcion = textoLimitado(ejercicio.descripcion, 400);
        if (descripcion) normalizado.descripcion = descripcion;
        const equipamiento = textoLimitado(ejercicio.equipamiento, 30);
        if (equipamiento) normalizado.equipamiento = equipamiento;
        resultado.push(normalizado);
        return resultado;
    }, []);
}

function normalizarHistorialPeso(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const porFecha = new Map();

    valor.forEach((registro) => {
        if (!esObjeto(registro) || !esFechaISOValida(registro.fecha)) {
            return;
        }

        const peso = numeroEnRango(registro.peso, 30, 300);
        if (peso !== null) {
            porFecha.set(registro.fecha, peso);
        }
    });

    return Array.from(porFecha, ([fecha, peso]) => ({ fecha, peso }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function normalizarSerieBorrador(serie) {
    if (!esObjeto(serie)) {
        return { peso: "", reps: "", completada: false, rpe: "", rir: "", tipo: "efectiva" };
    }

    return {
        peso: typeof serie.peso === "string" ? serie.peso.slice(0, 12) : "",
        reps: typeof serie.reps === "string" ? serie.reps.slice(0, 4) : "",
        completada: Boolean(serie.completada),
        rpe: typeof serie.rpe === "string" ? serie.rpe.slice(0, 4) : "",
        rir: typeof serie.rir === "string" ? serie.rir.slice(0, 4) : "",
        tipo: serie.tipo === "calentamiento" ? "calentamiento" : "efectiva"
    };
}

function normalizarEjercicioBorrador(valor) {
    if (!esObjeto(valor) || typeof valor.ejercicioId !== "string" || !valor.ejercicioId.trim()) {
        return null;
    }

    const series = Array.isArray(valor.series)
        ? valor.series.slice(0, 40).map(normalizarSerieBorrador)
        : [];
    const resultado = {
        ejercicioId: valor.ejercicioId.slice(0, 80),
        series
    };
    const descanso = Number(valor.descansoSeg);
    if (Number.isInteger(descanso) && descanso >= 0 && descanso <= 900) {
        resultado.descansoSeg = descanso;
    }
    const nota = textoLimitado(valor.nota, 240);
    if (nota) resultado.nota = nota;
    const superserie = textoLimitado(valor.superserie, 30);
    if (superserie) resultado.superserie = superserie;
    return resultado;
}

function normalizarBorrador(valor) {
    if (!esObjeto(valor) || !Array.isArray(valor.ejercicios)) {
        return null;
    }

    const ejercicios = valor.ejercicios
        .map(normalizarEjercicioBorrador)
        .filter(Boolean);

    if (ejercicios.length === 0 && typeof valor.entrenoId !== "string") {
        return null;
    }

    const inicio = Number(valor.inicioEn);
    const borrador = {
        fecha: esFechaISOValida(valor.fecha) ? valor.fecha : hoyLocal(),
        ejercicios,
        entrenoId: typeof valor.entrenoId === "string" && valor.entrenoId.trim()
            ? valor.entrenoId
            : null
    };

    if (typeof valor.rutinaId === "string" && valor.rutinaId.trim()) {
        borrador.rutinaId = valor.rutinaId.slice(0, 80);
    }
    if (typeof valor.diaId === "string" && valor.diaId.trim()) {
        borrador.diaId = valor.diaId.slice(0, 80);
    }
    if (typeof valor.nombreDia === "string" && valor.nombreDia.trim()) {
        borrador.nombreDia = valor.nombreDia.slice(0, 60);
    }
    if (Number.isFinite(inicio) && inicio > 0) {
        borrador.inicioEn = inicio;
    }

    return borrador;
}

function normalizarEjercicioRutina(valor, indice) {
    if (!esObjeto(valor) || typeof valor.ejercicioId !== "string" || !valor.ejercicioId.trim()) {
        return null;
    }

    const series = Number(valor.series);
    const repsMin = Number(valor.repsMin);
    const repsMax = Number(valor.repsMax);
    const descansoSeg = Number(valor.descansoSeg);
    const pesoInicial = valor.pesoInicial === null || valor.pesoInicial === undefined || valor.pesoInicial === ""
        ? null
        : numeroEnRango(valor.pesoInicial, 0.5, 500);
    const incremento = valor.incremento === null || valor.incremento === undefined || valor.incremento === ""
        ? null
        : numeroEnRango(valor.incremento, 0.5, 20);
    const superserie = textoLimitado(valor.superserie, 30);

    return {
        id: typeof valor.id === "string" && valor.id.trim()
            ? valor.id.slice(0, 80)
            : `ej-${indice + 1}-${Math.random().toString(36).slice(2, 7)}`,
        ejercicioId: valor.ejercicioId.slice(0, 80),
        series: Number.isInteger(series) && series >= 1 && series <= 20 ? series : 3,
        repsMin: Number.isInteger(repsMin) && repsMin >= 1 && repsMin <= 50 ? repsMin : 8,
        repsMax: Number.isInteger(repsMax) && repsMax >= 1 && repsMax <= 50 ? repsMax : 12,
        pesoInicial,
        descansoSeg: Number.isInteger(descansoSeg) && descansoSeg >= 0 && descansoSeg <= 900 ? descansoSeg : 90,
        nota: textoLimitado(valor.nota, 240),
        superserie: superserie || null,
        incremento
    };
}

function normalizarDiaRutina(valor, indice) {
    if (!esObjeto(valor)) {
        return null;
    }

    const ejercicios = Array.isArray(valor.ejercicios)
        ? valor.ejercicios.map(normalizarEjercicioRutina).filter(Boolean).slice(0, 40)
        : [];

    return {
        id: typeof valor.id === "string" && valor.id.trim()
            ? valor.id.slice(0, 80)
            : `dia-${indice + 1}-${Math.random().toString(36).slice(2, 7)}`,
        nombre: textoLimitado(valor.nombre, 50) || `Día ${indice + 1}`,
        ejercicios,
        descansoSeg: Number.isInteger(Number(valor.descansoSeg)) ? Math.max(0, Math.min(900, Number(valor.descansoSeg))) : 90
    };
}

function normalizarRutinas(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const ids = new Set();

    return valor.reduce((resultado, rutina) => {
        if (!esObjeto(rutina) || typeof rutina.id !== "string" || !rutina.id.trim() || ids.has(rutina.id)) {
            return resultado;
        }

        const nombre = textoLimitado(rutina.nombre, 60);
        if (!nombre) {
            return resultado;
        }

        const dias = Array.isArray(rutina.dias)
            ? rutina.dias.map(normalizarDiaRutina).filter(Boolean).slice(0, 14)
            : [];

        if (dias.length === 0) {
            return resultado;
        }

        const equipamiento = Array.isArray(rutina.equipamiento)
            ? [...new Set(rutina.equipamiento.map((item) => textoLimitado(item, 30)).filter(Boolean))].slice(0, 10)
            : [];

        ids.add(rutina.id);
        resultado.push({
            id: rutina.id.slice(0, 80),
            nombre,
            descripcion: textoLimitado(rutina.descripcion, 400),
            objetivo: textoLimitado(rutina.objetivo, 30),
            nivel: ["principiante", "intermedio", "avanzado"].includes(rutina.nivel) ? rutina.nivel : "intermedio",
            equipamiento,
            creadaEl: esFechaISOValida(rutina.creadaEl) ? rutina.creadaEl : hoyLocal(),
            actualizadaEl: esFechaISOValida(rutina.actualizadaEl) ? rutina.actualizadaEl : hoyLocal(),
            dias
        });
        return resultado;
    }, []);
}

const CAMPOS_MEDIDA = ["cuello", "pecho", "cintura", "cadera", "brazo", "muslo", "pantorrilla"];

function normalizarMedidas(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const porFecha = new Map();

    valor.forEach((registro) => {
        if (!esObjeto(registro) || !esFechaISOValida(registro.fecha)) {
            return;
        }

        const medidas = {};
        CAMPOS_MEDIDA.forEach((campo) => {
            if (registro[campo] === null || registro[campo] === undefined || registro[campo] === "") {
                return;
            }
            const numero = numeroEnRango(registro[campo], 10, 300);
            if (numero !== null) {
                medidas[campo] = numero;
            }
        });

        if (Object.keys(medidas).length > 0) {
            porFecha.set(registro.fecha, { fecha: registro.fecha, ...medidas });
        }
    });

    return Array.from(porFecha.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function normalizarFotos(valor) {
    if (!Array.isArray(valor)) {
        return [];
    }

    const vistos = new Set();

    return valor.reduce((resultado, foto) => {
        if (!esObjeto(foto) || typeof foto.id !== "string" || !foto.id.trim() || vistos.has(foto.id)) {
            return resultado;
        }

        if (typeof foto.dataUrl !== "string" || !foto.dataUrl.startsWith("data:image/") || foto.dataUrl.length > 900000) {
            return resultado;
        }

        if (!esFechaISOValida(foto.fecha)) {
            return resultado;
        }

        vistos.add(foto.id);
        resultado.push({
            id: foto.id.slice(0, 80),
            fecha: foto.fecha,
            dataUrl: foto.dataUrl,
            nota: textoLimitado(foto.nota, 160)
        });
        return resultado;
    }, []).slice(-80);
}

function normalizarAsistente(valor) {
    const entrada = esObjeto(valor) ? valor : {};
    return {
        proveedor: entrada.proveedor === "compatible" ? "compatible" : "local",
        endpoint: textoLimitado(entrada.endpoint, 300),
        modelo: textoLimitado(entrada.modelo, 120),
        clave: textoLimitado(entrada.clave, 300)
    };
}

function normalizarDatos(valor) {
    if (!esObjeto(valor)) {
        return crearDatosPorDefecto();
    }

    const rutinas = normalizarRutinas(valor.rutinas);
    const rutinaActivaId = typeof valor.rutinaActivaId === "string"
        && rutinas.some((rutina) => rutina.id === valor.rutinaActivaId)
        ? valor.rutinaActivaId
        : null;

    return {
        version: VERSION_DATOS,
        perfil: normalizarPerfil(valor.perfil),
        entrenos: normalizarEntrenos(valor.entrenos),
        ajustes: normalizarAjustes(valor.ajustes),
        ejerciciosPropios: normalizarEjerciciosPropios(valor.ejerciciosPropios),
        borrador: normalizarBorrador(valor.borrador),
        historialPesoCorporal: normalizarHistorialPeso(valor.historialPesoCorporal),
        medidasCorporales: normalizarMedidas(valor.medidasCorporales),
        fotosProgreso: normalizarFotos(valor.fotosProgreso),
        rutinas,
        rutinaActivaId,
        asistente: normalizarAsistente(valor.asistente)
    };
}

export function normalizarDatosImportados(valor) {
    if (!esObjeto(valor) || !Array.isArray(valor.entrenos)) {
        return null;
    }

    return normalizarDatos(valor);
}

export function crearDatosVacios() {
    return crearDatosPorDefecto();
}

export function cargarDatos() {
    try {
        const texto = localStorage.getItem(CLAVE_DATOS);
        if (!texto) {
            return crearDatosPorDefecto();
        }

        const bruto = JSON.parse(texto);
        const datos = normalizarDatos(bruto);

        // Si el almacenamiento venía de una versión anterior (v1), se persiste
        // la migración ya normalizada para que los campos nuevos queden fijos.
        if (!esObjeto(bruto) || bruto.version !== VERSION_DATOS) {
            try {
                localStorage.setItem(CLAVE_DATOS, JSON.stringify(datos));
            } catch (errorMigracion) {
                console.warn("No se pudo guardar la migración de datos.", errorMigracion);
            }
        }

        return datos;
    } catch (error) {
        console.warn("No se pudieron leer los datos guardados. Se usarán datos vacíos.", error);

        try {
            localStorage.removeItem(CLAVE_DATOS);
        } catch (errorLimpieza) {
            console.warn("Tampoco se pudo limpiar el almacenamiento local.", errorLimpieza);
        }

        return crearDatosPorDefecto();
    }
}

export function guardarDatos(datos) {
    try {
        const datosConVersion = { ...datos, version: VERSION_DATOS };
        localStorage.setItem(CLAVE_DATOS, JSON.stringify(datosConVersion));
    } catch (error) {
        console.warn("No se pudieron guardar los datos en este dispositivo.", error);
        return false;
    }

    if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("ironpulse:datos-actualizados"));
    }

    return true;
}

export function actualizarDatos(modificador) {
    if (typeof modificador !== "function") {
        return null;
    }

    const datos = cargarDatos();
    const resultado = modificador(datos) ?? datos;

    return guardarDatos(resultado) ? resultado : null;
}
