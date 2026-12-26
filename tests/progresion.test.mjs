import test from "node:test";
import assert from "node:assert/strict";
import { calcular1RMEstimado } from "../js/estandares.js";
import {
    calcularRecomendacionEjercicio,
    redondearAIncremento
} from "../js/progresion.js";

function entreno(id, fecha, ejercicioId, series) {
    return {
        id,
        fecha,
        ejercicios: [{ ejercicioId, series }]
    };
}

const OBJETIVO = { series: 3, repsMin: 8, repsMax: 12 };

test("1RM estimado usa la fórmula de Epley peso × (1 + 0,033 × reps)", () => {
    assert.equal(calcular1RMEstimado(100, 5), 116.5);
    assert.equal(calcular1RMEstimado(80, 10), 106.4);
    assert.equal(calcular1RMEstimado(0, 10), 0);
    assert.equal(calcular1RMEstimado(50, 0), 0);
});

test("redondearAIncremento redondea al múltiplo más cercano", () => {
    assert.equal(redondearAIncremento(62.4, 2.5), 62.5);
    assert.equal(redondearAIncremento(61.1, 2.5), 60);
    assert.equal(redondearAIncremento(41, 1.25), 41.25);
    assert.equal(redondearAIncremento(0, 2.5), 0);
    assert.equal(redondearAIncremento(50, 0), 50);
});

test("sin historial no se inventan aumentos", () => {
    const sinPesoInicial = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos: [],
        objetivo: OBJETIVO
    });
    assert.equal(sinPesoInicial.estado, "sin-datos");
    assert.equal(sinPesoInicial.accion, "mantener");
    assert.equal(sinPesoInicial.series[0].pesoRecomendado, null);
    assert.equal(sinPesoInicial.series[0].accion, "mantener");

    const conPesoInicial = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos: [],
        objetivo: { ...OBJETIVO, pesoInicial: 40 }
    });
    assert.equal(conPesoInicial.accion, "iniciar");
    assert.equal(conPesoInicial.series[0].pesoRecomendado, 40);
});

test("con una sola sesión se mantiene la carga y no se sube", () => {
    const entrenos = [entreno("e1", "2026-01-05", "press-banca", [
        { peso: 60, reps: 10 }, { peso: 60, reps: 10 }, { peso: 60, reps: 9 }
    ])];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: OBJETIVO
    });

    assert.equal(recomendacion.estado, "insuficiente");
    assert.equal(recomendacion.accion, "mantener");
    recomendacion.series.forEach((serie) => {
        assert.equal(serie.accion, "mantener");
        assert.ok(serie.pesoRecomendado <= serie.pesoAnterior);
    });
});

test("dos sesiones estables (< 5 kg de variación) proponen +2,5 kg", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [
            { peso: 60, reps: 10 }, { peso: 60, reps: 10 }, { peso: 60, reps: 10 }
        ]),
        entreno("e2", "2026-01-12", "press-banca", [
            { peso: 62.5, reps: 10 }, { peso: 62.5, reps: 10 }, { peso: 62.5, reps: 9 }
        ])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: OBJETIVO
    });

    assert.equal(recomendacion.estado, "estable");
    assert.equal(recomendacion.accion, "aumentar");
    assert.equal(recomendacion.series[0].pesoRecomendado, 65);
    assert.equal(recomendacion.series[0].repsObjetivo, 8);
    assert.equal(recomendacion.series[1].pesoRecomendado, 65);
    // La tercera serie bajó a 9 reps: el delta de 1RM sigue por debajo de 5 kg.
    assert.equal(recomendacion.series[2].pesoRecomendado, 65);
    assert.equal(recomendacion.comparaciones.length, 3);
});

test("variación >= 5 kg se considera inestable y no aumenta la carga", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [
            { peso: 60, reps: 10 }, { peso: 60, reps: 10 }, { peso: 60, reps: 10 }
        ]),
        entreno("e2", "2026-01-12", "press-banca", [
            { peso: 70, reps: 10 }, { peso: 70, reps: 10 }, { peso: 70, reps: 10 }
        ])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: OBJETIVO
    });

    assert.equal(recomendacion.estado, "inestable");
    assert.notEqual(recomendacion.accion, "aumentar");
    recomendacion.series.forEach((serie) => {
        assert.ok(serie.pesoRecomendado <= serie.pesoAnterior);
        assert.notEqual(serie.accion, "aumentar");
    });
    assert.equal(recomendacion.series[0].repsObjetivo, 12);
});

test("no se sube el peso con series de 20 o más repeticiones", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "curl-polea", [
            { peso: 20, reps: 20 }, { peso: 20, reps: 20 }, { peso: 20, reps: 20 }
        ]),
        entreno("e2", "2026-01-12", "curl-polea", [
            { peso: 20, reps: 21 }, { peso: 20, reps: 20 }, { peso: 20, reps: 20 }
        ])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "curl-polea",
        entrenos,
        objetivo: OBJETIVO
    });

    assert.equal(recomendacion.estado, "estable");
    assert.equal(recomendacion.accion, "mantener");
    recomendacion.series.forEach((serie) => {
        assert.equal(serie.accion, "mantener");
        assert.equal(serie.pesoRecomendado, serie.pesoAnterior);
    });
});

test("se respetan incrementos configurables por ejercicio y manuales", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [{ peso: 60, reps: 10 }]),
        entreno("e2", "2026-01-12", "press-banca", [{ peso: 60, reps: 10 }])
    ];

    const porEjercicio = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        config: { incrementoDefecto: 2.5, incrementosPorEjercicio: { "press-banca": 1.25 } },
        objetivo: { ...OBJETIVO, series: 1 }
    });
    assert.equal(porEjercicio.series[0].pesoRecomendado, 61.25);

    const manual = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: { ...OBJETIVO, series: 1, incremento: 5 }
    });
    assert.equal(manual.series[0].pesoRecomendado, 65);

    const defecto = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        config: { incrementoDefecto: 5 },
        objetivo: { ...OBJETIVO, series: 1 }
    });
    assert.equal(defecto.series[0].pesoRecomendado, 65);
});

test("los ejercicios asistidos progresan reduciendo la asistencia", () => {
    const asistido = { asistido: true };
    const entrenos = [
        entreno("e1", "2026-01-05", "dominadas-asistidas", [{ peso: 20, reps: 10 }, { peso: 20, reps: 10 }]),
        entreno("e2", "2026-01-12", "dominadas-asistidas", [{ peso: 20, reps: 10 }, { peso: 20, reps: 10 }])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "dominadas-asistidas",
        ejercicio: asistido,
        entrenos,
        objetivo: { series: 2, repsMin: 8, repsMax: 12 }
    });

    assert.equal(recomendacion.estado, "estable");
    assert.equal(recomendacion.accion, "reducir-asistencia");
    assert.equal(recomendacion.series[0].pesoRecomendado, 17.5);
    assert.equal(recomendacion.series[0].accion, "reducir-asistencia");
});

test("la semana de descarga reduce la carga según el porcentaje configurado", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [{ peso: 60, reps: 10 }]),
        entreno("e2", "2026-01-12", "press-banca", [{ peso: 60, reps: 10 }])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        config: { deload: { activa: true, cadaSemanas: 0, reduccionPct: 10 } },
        objetivo: { ...OBJETIVO, series: 1 }
    });

    assert.equal(recomendacion.estado, "deload");
    assert.equal(recomendacion.accion, "deload");
    assert.equal(recomendacion.series[0].accion, "deload");
    // 60 × 0,9 = 54 → redondeado a múltiplo de 2,5 = 55.
    assert.equal(recomendacion.series[0].pesoRecomendado, 55);
});

test("las series de calentamiento no cuentan para la progresión", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [
            { peso: 100, reps: 5, tipo: "calentamiento" },
            { peso: 60, reps: 10 },
            { peso: 60, reps: 10 }
        ]),
        entreno("e2", "2026-01-12", "press-banca", [
            { peso: 110, reps: 5, tipo: "calentamiento" },
            { peso: 60, reps: 10 },
            { peso: 60, reps: 10 }
        ])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: { series: 2, repsMin: 8, repsMax: 12 }
    });

    assert.equal(recomendacion.estado, "estable");
    assert.equal(recomendacion.accion, "aumentar");
    assert.equal(recomendacion.series[0].pesoAnterior, 60);
    assert.equal(recomendacion.series[0].pesoRecomendado, 62.5);
});

test("excluir la sesión en edición evita comparar consigo misma", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [{ peso: 60, reps: 10 }]),
        entreno("e2", "2026-01-12", "press-banca", [{ peso: 60, reps: 10 }])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        excluirEntrenoId: "e2",
        objetivo: { ...OBJETIVO, series: 1 }
    });

    assert.equal(recomendacion.estado, "insuficiente");
    assert.equal(recomendacion.ultimaSesion.entrenoId, "e1");
});

test("un RPE muy alto frena el aumento aunque el rendimiento sea estable", () => {
    const entrenos = [
        entreno("e1", "2026-01-05", "press-banca", [{ peso: 60, reps: 10, rpe: 9 }]),
        entreno("e2", "2026-01-12", "press-banca", [{ peso: 60, reps: 10, rpe: 10 }])
    ];
    const recomendacion = calcularRecomendacionEjercicio({
        ejercicioId: "press-banca",
        entrenos,
        objetivo: { ...OBJETIVO, series: 1 }
    });

    assert.equal(recomendacion.estado, "estable");
    assert.equal(recomendacion.accion, "mantener");
    assert.equal(recomendacion.series[0].pesoRecomendado, 60);
});
