import test from "node:test";
import assert from "node:assert/strict";
import {
    calcularEstadisticasEjercicio,
    calcularEstadisticasGenerales,
    calcularEstadisticasMusculares,
    calcularProgresoCorporal,
    calcularRecordsPersonales,
    calcularSeriesSemanaActual,
    resumirEntreno
} from "../js/estadisticas.js";
import { normalizarDatosImportados } from "../js/almacen.js";
import { crearRutinaDesdePlantilla, duplicarRutina, obtenerSiguienteDia, PLANTILLAS, validarRutina } from "../js/rutinas.js";
import {
    crearPerfilPublico,
    crearPublicacionEntreno,
    exportarInstantaneaSocial
} from "../js/social.js";

const HOY = "2026-01-15"; // jueves

function crearDatos() {
    return {
        version: 2,
        perfil: {
            nombre: "Alex",
            foto: "data:image/png;base64,AAAA",
            privacidad: {
                perfilPublico: false,
                compartirEntrenos: false,
                compartirFotos: false,
                permitirSeguidores: false
            }
        },
        ajustes: {
            sexo: "masculino",
            pesoCorporal: 80,
            objetivoSemanal: 3,
            progresion: { incrementoDefecto: 2.5, incrementosPorEjercicio: {}, variacionEstableKg: 5, incrementoEstableKg: 2.5, deload: { activa: false, cadaSemanas: 0, reduccionPct: 10 } }
        },
        ejerciciosPropios: [],
        entrenos: [
            {
                id: "e1",
                fecha: "2026-01-05",
                duracionMin: 40,
                ejercicios: [
                    { ejercicioId: "press-banca", series: [{ peso: 60, reps: 10 }, { peso: 60, reps: 8, tipo: "calentamiento" }] },
                    { ejercicioId: "curl-barra-z", series: [{ peso: 20, reps: 12 }, { peso: 20, reps: 10 }] },
                    { ejercicioId: "extension-triceps-polea", series: [{ peso: 25, reps: 12 }] }
                ]
            },
            {
                id: "e2",
                fecha: "2026-01-12",
                duracionMin: 50,
                ejercicios: [
                    { ejercicioId: "press-banca", series: [{ peso: 65, reps: 10 }, { peso: 65, reps: 8 }] },
                    { ejercicioId: "curl-barra-z", series: [{ peso: 22.5, reps: 10 }] },
                    { ejercicioId: "crunch-maquina", series: [{ peso: 30, reps: 15 }] }
                ]
            },
            {
                id: "e3",
                fecha: "2026-01-14",
                duracionMin: 30,
                ejercicios: [
                    { ejercicioId: "press-banca", series: [{ peso: 65, reps: 10 }] }
                ]
            }
        ],
        historialPesoCorporal: [
            { fecha: "2026-01-12", peso: 80 },
            { fecha: "2026-01-02", peso: 81.2 }
        ],
        medidasCorporales: [
            { fecha: "2026-01-02", cintura: 85, brazo: 36 },
            { fecha: "2026-01-12", cintura: 84, brazo: 36.5, pecho: 102 }
        ],
        fotosProgreso: [
            { id: "f1", fecha: "2026-01-02", dataUrl: "data:image/png;base64,AAAA", nota: "inicio" },
            { id: "f2", fecha: "2026-01-12", dataUrl: "data:image/png;base64,BBBB", nota: "avance" }
        ],
        rutinas: [],
        rutinaActual: null
    };
}

test("resumirEntreno excluye el calentamiento de series y volumen", () => {
    const datos = crearDatos();
    const resumen = resumirEntreno(datos.entrenos[0]);
    // Press: solo 60×10 efectiva = 600; curl: 240 + 200; extensión: 300.
    assert.equal(resumen.totalSeries, 4);
    assert.equal(resumen.volumen, 600 + 240 + 200 + 300);
    assert.equal(resumen.duracionMin, 40);
});

test("estadísticas generales suman sesiones, volumen, duración y frecuencia", () => {
    const datos = crearDatos();
    const general = calcularEstadisticasGenerales(datos, { hoy: HOY });

    assert.equal(general.totalEntrenos, 3);
    assert.equal(general.totalSeries, 9);
    assert.equal(general.volumenTotal, 1340 + 1845 + 650);
    assert.equal(general.tiempoTotalMin, 120);
    assert.equal(general.promedioDuracionMin, 40);
    assert.ok(general.frecuenciaSemanalPromedio > 0);
    assert.equal(general.totalRecords >= 3, true);
    assert.equal(general.porMusculo.find((m) => m.nombre === "Brazos").series, 4);
    assert.equal(general.porMusculo.find((m) => m.nombre === "Pecho").series, 4);
    assert.equal(general.porMusculo.find((m) => m.nombre === "Core").series, 1);
    assert.equal(general.porMusculo.find((m) => m.nombre === "Piernas").series, 0);
});

test("récords personales distinguen primer registro y mejoras posteriores", () => {
    const datos = crearDatos();
    const records = calcularRecordsPersonales(datos, 50);
    const dePress = records.filter((record) => record.ejercicioId === "press-banca");

    assert.equal(dePress.filter((r) => r.tipo === "primer-registro").length, 1);
    assert.equal(dePress.some((r) => r.tipo === "1rm" && r.fecha === "2026-01-12"), true);
    assert.equal(dePress.some((r) => r.tipo === "peso" && r.valor === 65), true);
    assert.equal(dePress.some((r) => r.tipo === "reps" && r.fecha === "2026-01-02"), false);
    // e2 tiene 65×10 (rm 86.45) y e3 repite 65×10: no debe generar otro PR de 1RM.
    assert.equal(dePress.filter((r) => r.tipo === "1rm" && r.fecha === "2026-01-14").length, 0);
    // Orden descendente por fecha.
    assert.equal(records[0].fecha >= records.at(-1).fecha, true);
});

test("estadísticas por ejercicio devuelven mejores marcas e historial", () => {
    const datos = crearDatos();
    const press = calcularEstadisticasEjercicio(datos, "press-banca");

    assert.equal(press.totalSesiones, 3);
    assert.equal(press.totalSeries, 4);
    assert.equal(press.mejorPeso.valor, 65);
    assert.equal(press.mejorRM.peso, 65);
    assert.equal(press.mejorRM.reps, 10);
    assert.ok(Math.abs(press.mejorRM.valor - 65 * (1 + 0.033 * 10)) < 0.001);
    assert.equal(press.sesiones[0].fecha, "2026-01-05");
    assert.equal(press.sesiones.at(-1).fecha, "2026-01-14");
});

test("estadísticas musculares agrupan Brazos y calculan la ventana de 4 semanas", () => {
    const datos = crearDatos();
    // Semana actual (lun 12 ene - dom 18 ene) y anteriores: 22 dic - 11 ene.
    const musculares = calcularEstadisticasMusculares(datos, { hoy: HOY, semanas: 4 });

    assert.equal(musculares.inicioVentana, "2025-12-22");
    const brazos = musculares.musculos.find((m) => m.musculo === "Brazos");
    assert.equal(brazos.seriesVentana, 4);
    assert.equal(brazos.seriesSemanaActual, 1);
    assert.deepEqual(brazos.grupos.sort(), ["Bíceps", "Tríceps"]);
    assert.equal(brazos.frecuencia, 2);
    const pecho = musculares.musculos.find((m) => m.musculo === "Pecho");
    assert.equal(pecho.seriesSemanaActual, 3);
    assert.equal(pecho.frecuencia, 3);
    const piernas = musculares.musculos.find((m) => m.musculo === "Piernas");
    assert.equal(piernas.seriesVentana, 0);
    assert.equal(piernas.distribucionPct, 0);
});

test("semana actual: 7 días de lunes a domingo con entrenos y series", () => {
    const dias = calcularSeriesSemanaActual(crearDatos(), HOY);
    assert.equal(dias.length, 7);
    assert.equal(dias[0].fecha, "2026-01-12");
    assert.equal(dias[6].fecha, "2026-01-18");
    const miercoles = dias.find((dia) => dia.fecha === "2026-01-14");
    assert.equal(miercoles.esHoy, false);
    assert.equal(miercoles.entrenos, 1);
    assert.equal(miercoles.series, 1);
    const jueves = dias.find((dia) => dia.fecha === HOY);
    assert.equal(jueves.esHoy, true);
    assert.equal(jueves.entrenos, 0);
});

test("progreso corporal ordena pesos, medidas y fotos", () => {
    const corporal = calcularProgresoCorporal(crearDatos());
    assert.equal(corporal.pesoActual, 80);
    assert.equal(corporal.cambioPesoTotal, -1.2);
    assert.equal(corporal.ultimaMedida.cintura, 84);
    assert.equal(corporal.deltasMedida.cintura, -1);
    assert.equal(corporal.fotos[0].fecha, "2026-01-12");
    assert.equal(corporal.totalFotos, 2);
});

test("migración v1 → v2 conserva datos y añade valores por defecto", () => {
    const datosV1 = {
        version: 1,
        entrenos: [{
            id: "e1",
            fecha: "2026-01-05",
            ejercicios: [{ ejercicioId: "press-banca", series: [{ peso: 60, reps: 10 }, { peso: 60, reps: 8, tipo: "calentamiento", rpe: 7 }, { peso: 0, reps: 0 }] }]
        }],
        ajustes: { sexo: "masculino", pesoCorporal: 75, objetivoSemanal: 4 },
        ejerciciosPropios: [{ id: "propio-x", nombre: "Mi ejercicio", grupo: "Pecho", rankeable: false }],
        borrador: null,
        historialPesoCorporal: [{ fecha: "2026-01-05", peso: 75 }]
    };
    const normalizado = normalizarDatosImportados(datosV1);

    assert.equal(normalizado.version, 2);
    assert.equal(normalizado.entrenos.length, 1);
    assert.equal(normalizado.entrenos[0].ejercicios[0].series.length, 2);
    assert.equal(normalizado.entrenos[0].ejercicios[0].series[1].tipo, "calentamiento");
    assert.equal(normalizado.entrenos[0].ejercicios[0].series[1].rpe, 7);
    assert.equal(normalizado.ajustes.objetivoSemanal, 4);
    assert.equal(normalizado.ajustes.progresion.incrementoDefecto, 2.5);
    assert.equal(normalizado.ajustes.progresion.deload.activa, false);
    assert.equal(normalizado.perfil.nombre, "");
    assert.equal(normalizado.perfil.unidades, "kg");
    assert.deepEqual(normalizado.rutinas, []);
    assert.deepEqual(normalizado.medidasCorporales, []);
    assert.equal(normalizado.asistente.proveedor, "local");
    assert.equal(normalizado.ejerciciosPropios[0].id, "propio-x");
});

test("normalización rechaza datos importados inválidos", () => {
    assert.equal(normalizarDatosImportados(null), null);
    assert.equal(normalizarDatosImportados({ entrenos: "no" }), null);
    assert.equal(normalizarDatosImportados({}), null);
});

test("plantillas de rutina son válidas y se pueden duplicar", () => {
    assert.equal(PLANTILLAS.length, 4);
    const generada = crearRutinaDesdePlantilla("push-pull-legs", { fecha: "2026-01-15" });
    assert.ok(generada);
    assert.equal(generada.dias.length, 3);
    assert.equal(generada.dias[0].nombre, "Push");
    assert.equal(generada.dias[0].ejercicios[0].ejercicioId, "press-banca");
    assert.equal(generada.dias[0].ejercicios[0].series, 4);
    assert.equal(generada.dias[0].ejercicios[0].descansoSeg, 120);

    const validacion = validarRutina(generada);
    assert.equal(validacion.valido, true);

    const copia = duplicarRutina(generada, { fecha: "2026-01-16" });
    assert.notEqual(copia.id, generada.id);
    assert.notEqual(copia.dias[0].id, generada.dias[0].id);
    assert.notEqual(copia.dias[0].ejercicios[0].id, generada.dias[0].ejercicios[0].id);
    assert.equal(copia.nombre, "Push / Pull / Legs (copia)");
    assert.equal(validarRutina(copia).valido, true);

    const invalida = validarRutina({ ...generada, dias: [] });
    assert.equal(invalida.valido, false);
});

test("siguiente día de rutina rota tras el último día completado", () => {
    const rutina = crearRutinaDesdePlantilla("push-pull-legs", { fecha: "2026-01-15" });
    const [push, pull, legs] = rutina.dias;

    const sinEntrenos = obtenerSiguienteDia(rutina, [], "2026-01-15");
    assert.equal(sinEntrenos.dia.id, push.id);
    assert.equal(sinEntrenos.indice, 0);

    const trasPush = obtenerSiguienteDia(rutina, [{
        id: "e1", fecha: "2026-01-14", rutinaId: rutina.id, diaId: push.id, ejercicios: []
    }], "2026-01-15");
    assert.equal(trasPush.dia.id, pull.id);
    assert.equal(trasPush.completadoHoy, false);

    const hoyCompletado = obtenerSiguienteDia(rutina, [{
        id: "e2", fecha: "2026-01-15", rutinaId: rutina.id, diaId: legs.id, ejercicios: []
    }], "2026-01-15");
    assert.equal(hoyCompletado.completadoHoy, true);
    assert.equal(hoyCompletado.dia.id, push.id);
});

test("capa social respeta privacidad y no expone datos sensibles", () => {
    const datos = crearDatos();
    assert.equal(crearPerfilPublico(datos), null);
    assert.equal(crearPublicacionEntreno(datos.entrenos[0], datos), null);

    datos.perfil.privacidad.perfilPublico = true;
    datos.perfil.privacidad.compartirEntrenos = true;
    datos.perfil.privacidad.compartirFotos = true;

    const perfil = crearPerfilPublico(datos);
    assert.equal(perfil.nombre, "Alex");
    assert.equal(perfil.foto.startsWith("data:image"), true);
    assert.equal("pesoCorporal" in perfil, false);
    assert.equal("medidasCorporales" in perfil, false);

    const publicacion = crearPublicacionEntreno(datos.entrenos[0], datos);
    assert.ok(publicacion);
    assert.equal(publicacion.tipo, "entreno");
    assert.equal(publicacion.ejercicios[0].nombre, "Press banca");

    const instantanea = exportarInstantaneaSocial(datos);
    const texto = JSON.stringify(instantanea);
    assert.equal(instantanea.publicaciones.length, 3);
    // La foto de perfil puede compartirse si está permitido, pero nunca las fotos de progreso.
    assert.equal(texto.includes("data:image/png;base64,BBBB"), false, "las fotos de progreso no se comparten");
    assert.equal(texto.includes("fotosProgreso"), false);
    assert.equal(texto.includes("medidas"), false);
    assert.equal(texto.includes("clave"), false);
    assert.equal(texto.includes("borrador"), false);
});
