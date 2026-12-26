import test from "node:test";
import assert from "node:assert/strict";
import { BIBLIOTECA_EJERCICIOS, GRUPOS_MUSCULARES_RANGO, obtenerEjercicio } from "../js/ejercicios.js";
import {
    RANGOS,
    UMBRALES_HOMBRE,
    calcular1RMEstimado,
    calcularRangoPorPuntuacion,
    calcularRangoPorRatio,
    expandirUmbrales,
    obtenerUmbrales
} from "../js/estandares.js";
import {
    calcularResumenRangos,
    compararInstantaneasRangos,
    obtenerMejorSerie
} from "../js/rangos.js";

test("escala de rangos: 8 familias de tres niveles y Simétrico", () => {
    assert.equal(RANGOS.length, 25);
    assert.equal(RANGOS[0].nombre, "Hierro I");
    assert.equal(RANGOS[1].nombre, "Hierro II");
    assert.equal(RANGOS[2].nombre, "Hierro III");
    assert.equal(RANGOS[3].nombre, "Bronce I");
    assert.equal(RANGOS[12].nombre, "Rubí I");
    assert.equal(RANGOS[15].nombre, "Esmeralda I");
    assert.equal(RANGOS[18].nombre, "Diamante I");
    assert.equal(RANGOS[21].nombre, "Campeón I");
    assert.equal(RANGOS[24].nombre, "Simétrico");
    assert.equal(RANGOS[24].familia, "Simétrico");
    assert.equal(new Set(RANGOS.map((rango) => rango.nombre)).size, 25);
});

test("todos los ejercicios rankeables tienen umbrales crecientes de 25 niveles", () => {
    const rankeables = BIBLIOTECA_EJERCICIOS.filter((ejercicio) => ejercicio.rankeable);
    assert.equal(rankeables.length, 44);

    rankeables.forEach((ejercicio) => {
        const umbrales = obtenerUmbrales(ejercicio.id, "masculino");
        assert.ok(Array.isArray(umbrales), `${ejercicio.id} debe tener umbrales`);
        assert.equal(umbrales.length, 25);
        umbrales.forEach((valor, indice) => {
            if (indice > 0) {
                assert.ok(valor > umbrales[indice - 1], `${ejercicio.id} debe ser creciente`);
            }
        });
        assert.equal(umbrales[24], Math.round(UMBRALES_HOMBRE[ejercicio.id][5] * 1.25 * 10000) / 10000);
    });
});

test("los umbrales femeninos escalan al 65 % y los datos inválidos devuelven null", () => {
    const masculino = obtenerUmbrales("press-banca", "masculino");
    const femenino = obtenerUmbrales("press-banca", "femenino");
    assert.equal(femenino[0], 0);
    assert.ok(Math.abs(femenino[1] - masculino[1] * 0.65) < 0.001);
    assert.equal(obtenerUmbrales("press-banca", "otro"), null);
    assert.equal(obtenerUmbrales("no-existe", "masculino"), null);
    assert.equal(expandirUmbrales([0, 1]), null);
    assert.equal(expandirUmbrales([0, 1, 1, 2, 3, 4]), null);
});

test("calcularRangoPorRatio sitúa cada ratio en su nivel y calcula el progreso", () => {
    const umbrales = obtenerUmbrales("press-banca", "masculino");
    // press-banca: anclas [0, 0.5, 0.9, 1.25, 1.6, 2.0] → Simétrico 2.5.
    assert.equal(calcularRangoPorRatio(0.5, umbrales).rango.nombre, "Bronce I");
    assert.equal(calcularRangoPorRatio(0.9, umbrales).rango.nombre, "Plata I");
    assert.equal(calcularRangoPorRatio(1.25, umbrales).rango.nombre, "Oro I");
    assert.equal(calcularRangoPorRatio(1.425, umbrales).rango.nombre, "Rubí I");
    assert.equal(calcularRangoPorRatio(1.6, umbrales).rango.nombre, "Esmeralda I");
    assert.equal(calcularRangoPorRatio(1.8, umbrales).rango.nombre, "Diamante I");
    assert.equal(calcularRangoPorRatio(2.0, umbrales).rango.nombre, "Campeón I");
    assert.equal(calcularRangoPorRatio(2.5, umbrales).rango.nombre, "Simétrico");
    assert.equal(calcularRangoPorRatio(3, umbrales).indice, 24);
    assert.equal(calcularRangoPorRatio(3, umbrales).progreso, 1);

    const oroII = calcularRangoPorRatio(1.315, umbrales);
    assert.equal(oroII.rango.nombre, "Oro II");
    assert.ok(oroII.progreso > 0 && oroII.progreso < 1);
    assert.equal(calcularRangoPorRatio(-1, umbrales), null);
    assert.equal(calcularRangoPorRatio("x", umbrales), null);
});

test("calcularRangoPorPuntuacion limita al nivel Simétrico", () => {
    assert.equal(calcularRangoPorPuntuacion(0).rango.nombre, "Hierro I");
    assert.equal(calcularRangoPorPuntuacion(13.5).rango.nombre, "Rubí II");
    assert.equal(calcularRangoPorPuntuacion(30).indice, 24);
    assert.equal(calcularRangoPorPuntuacion(30).progreso, 1);
    assert.equal(calcularRangoPorPuntuacion(-2), null);
});

test("obtenerMejorSerie ignora calentamiento y calcula el 1RM con Epley", () => {
    const mejor = obtenerMejorSerie([
        { peso: 100, reps: 3, tipo: "calentamiento" },
        { peso: 80, reps: 8 },
        { peso: 70, reps: 12 }
    ]);
    assert.equal(mejor.peso, 80);
    assert.equal(mejor.reps, 8);
    assert.ok(Math.abs(mejor.rm - calcular1RMEstimado(80, 8)) < 1e-9);
    assert.equal(obtenerMejorSerie([{ peso: 50, reps: 5, tipo: "calentamiento" }]), null);
    assert.equal(obtenerMejorSerie([]), null);
});

test("resumen de rangos agrupa músculos (Brazos, Pecho, Espalda, Hombros, Piernas, Core)", () => {
    const entrenos = [{
        id: "e1",
        fecha: "2026-01-10",
        ejercicios: [
            { ejercicioId: "press-banca", series: [{ peso: 80, reps: 5 }] },
            { ejercicioId: "curl-barra-z", series: [{ peso: 30, reps: 10 }] },
            { ejercicioId: "press-frances", series: [{ peso: 30, reps: 10 }] }
        ]
    }];
    const resumen = calcularResumenRangos(entrenos, { sexo: "masculino", pesoCorporal: 80 });

    assert.deepEqual(resumen.datosFaltantes, []);
    assert.deepEqual(resumen.grupos.map((grupo) => grupo.nombre), ["Brazos", "Pecho", "Espalda", "Hombros", "Piernas", "Core"]);
    assert.equal(resumen.global.totalGrupos, 6);
    assert.equal(resumen.global.gruposConDatos, 2);

    const brazos = resumen.grupos.find((grupo) => grupo.nombre === "Brazos");
    assert.equal(brazos.sinDatos, false);
    assert.equal(brazos.cantidad, 2);
    assert.deepEqual(brazos.gruposInternos, ["Bíceps", "Tríceps"]);
    assert.ok(brazos.puntuacion > 0);

    const pecho = resumen.grupos.find((grupo) => grupo.nombre === "Pecho");
    // 80×5 → rm 93,2 / 80 = 1,165 → Plata III (índice 8).
    assert.equal(pecho.rango.rango.nombre, "Plata III");

    const piernas = resumen.grupos.find((grupo) => grupo.nombre === "Piernas");
    assert.equal(piernas.sinDatos, true);
    assert.equal(piernas.rango, null);
    assert.ok(resumen.global.rango);
});

test("resumen de rangos sin perfil devuelve datos faltantes y no inventa rangos", () => {
    const resumen = calcularResumenRangos([], { sexo: null, pesoCorporal: null });
    assert.deepEqual(resumen.datosFaltantes, ["sexo", "peso corporal"]);
    assert.equal(resumen.global, null);
    assert.deepEqual(resumen.grupos, []);
});

test("compararInstantaneasRangos solo notifica subidas", () => {
    const anterior = {
        version: 1,
        global: { indice: 5, nombre: "Bronce III", familia: "Bronce" },
        grupos: {
            Pecho: { indice: 8, nombre: "Plata III", familia: "Plata" },
            Piernas: { indice: 2, nombre: "Hierro III", familia: "Hierro" }
        }
    };
    const nueva = {
        version: 1,
        global: { indice: 6, nombre: "Plata I", familia: "Plata" },
        grupos: {
            Pecho: { indice: 8, nombre: "Plata III", familia: "Plata" },
            Piernas: { indice: 3, nombre: "Bronce I", familia: "Bronce" }
        }
    };
    const subidas = compararInstantaneasRangos(anterior, nueva);
    assert.equal(subidas.length, 2);
    assert.equal(subidas[0].tipo, "global");
    assert.equal(subidas[0].nuevo.nombre, "Plata I");
    assert.equal(subidas[1].nombre, "Piernas");
    assert.equal(compararInstantaneasRangos(nueva, anterior).length, 0);
    assert.deepEqual(compararInstantaneasRangos(null, nueva), []);
});

test("agrupación muscular y biblioteca ampliada son coherentes", () => {
    assert.deepEqual([...GRUPOS_MUSCULARES_RANGO], ["Brazos", "Pecho", "Espalda", "Hombros", "Piernas", "Core"]);
    const ids = BIBLIOTECA_EJERCICIOS.map((ejercicio) => ejercicio.id);
    assert.equal(new Set(ids).size, ids.length);
    // Los 43 ids originales siguen presentes.
    [
        "aperturas-maquina", "aperturas-mancuernas", "press-inclinado-maquina", "press-inclinado-mancuernas",
        "press-pecho-maquina", "press-banca-mancuernas", "press-banca", "cruces-polea", "fondos",
        "jalon-al-pecho", "jalon-cerrado", "remo-sentado-cerrado", "remo-sentado-amplio", "remo-t",
        "jalon-maquina", "remo-mancuerna", "dominadas-supinas", "dominadas", "face-pull", "remo-maquina",
        "pullover-mancuerna", "curl-martillo", "curl-banco-inclinado", "curl-predicador", "curl-polea",
        "curl-barra-z", "jalon-tras-nuca", "extension-triceps-polea", "press-frances", "extension-unilateral",
        "katana", "elevaciones-laterales", "elevaciones-laterales-maquina", "press-militar", "pajaros",
        "sentadilla-smith", "prensa-piernas", "extension-piernas", "curl-femoral", "curl-femoral-sentado",
        "hip-thrust", "sentadilla-hacka", "gemelos-sentados"
    ].forEach((id) => {
        assert.ok(ids.includes(id), `falta el ejercicio ${id}`);
    });
    const press = obtenerEjercicio("press-banca");
    assert.equal(press.grupo, "Pecho");
    assert.ok(press.instrucciones.length >= 3);
    assert.ok(press.consejos.length >= 2);
    assert.ok(press.errores.length >= 2);
    assert.ok(press.equipamiento);
    assert.ok(press.dificultad);
    assert.ok(press.tipo);
});
