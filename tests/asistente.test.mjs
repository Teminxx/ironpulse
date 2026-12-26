import test from "node:test";
import assert from "node:assert/strict";
import { responderConsulta } from "../js/asistente-motor.js";

const HOY = "2026-01-15";

function crearDatos() {
    return {
        version: 2,
        perfil: { nombre: "Alex", privacidad: {} },
        ajustes: {
            sexo: "masculino",
            pesoCorporal: 80,
            objetivoSemanal: 3,
            progresion: {
                incrementoDefecto: 2.5,
                incrementosPorEjercicio: {},
                variacionEstableKg: 5,
                incrementoEstableKg: 2.5,
                deload: { activa: false, cadaSemanas: 0, reduccionPct: 10 }
            }
        },
        ejerciciosPropios: [],
        entrenos: [
            {
                id: "e1",
                fecha: "2026-01-08",
                duracionMin: 45,
                ejercicios: [
                    { ejercicioId: "press-banca", series: [{ peso: 70, reps: 8 }, { peso: 70, reps: 8 }, { peso: 70, reps: 8 }] }
                ]
            },
            {
                id: "e2",
                fecha: "2026-01-12",
                duracionMin: 50,
                ejercicios: [
                    { ejercicioId: "press-banca", series: [{ peso: 72.5, reps: 8 }, { peso: 72.5, reps: 8 }, { peso: 72.5, reps: 8 }] },
                    { ejercicioId: "curl-barra-z", series: [{ peso: 25, reps: 10 }, { peso: 25, reps: 10 }] }
                ]
            }
        ],
        historialPesoCorporal: [],
        medidasCorporales: [],
        fotosProgreso: [],
        rutinas: []
    };
}

test("sin datos responde con honestidad y no inventa entrenamientos", () => {
    const respuesta = responderConsulta("¿Cuál fue mi último entrenamiento?", {
        entrenos: [],
        ejerciciosPropios: [],
        ajustes: {}
    }, { hoy: HOY });

    assert.equal(respuesta.tipo, "sin-datos");
    assert.match(respuesta.texto, /Todavía no hay entrenamientos/);
});

test("pregunta vacía devuelve ayuda con sugerencias", () => {
    const respuesta = responderConsulta("   ", crearDatos(), { hoy: HOY });
    assert.equal(respuesta.tipo, "ayuda");
    assert.ok(respuesta.sugerencias.length > 0);
});

test("resume el último entrenamiento con fecha, ejercicios y volumen reales", () => {
    const respuesta = responderConsulta("¿Cuál fue mi último entrenamiento?", crearDatos(), { hoy: HOY });

    assert.equal(respuesta.tipo, "ultimo-entreno");
    assert.match(respuesta.texto, /12 ene/);
    assert.match(respuesta.texto, /Press banca: 72,5×8/);
    assert.match(respuesta.texto, /Curl con barra Z/);
    assert.match(respuesta.texto, /50 min/);
});

test("responde mejor marca y próxima carga de un ejercicio por su nombre", () => {
    const datos = crearDatos();
    const marca = responderConsulta("¿Cuánto peso levanto en press banca?", datos, { hoy: HOY });
    assert.equal(marca.tipo, "ejercicio");
    assert.equal(marca.ejercicioId, "press-banca");
    assert.match(marca.texto, /Press banca/);
    assert.match(marca.texto, /1RM estimado/);

    const carga = responderConsulta("¿Cuánto peso uso en press banca la próxima sesión?", datos, { hoy: HOY });
    assert.equal(carga.tipo, "siguiente-carga");
    assert.equal(carga.ejercicioId, "press-banca");
    assert.match(carga.texto, /75 kg/);
    assert.match(carga.texto, /sube 2\.5 kg|Rendimiento estable/i);
});

test("detecta el músculo menos entrenado y las series semanales", () => {
    const datos = crearDatos();
    const menos = responderConsulta("¿Qué músculo entreno menos?", datos, { hoy: HOY });
    assert.equal(menos.tipo, "musculo-menos");
    assert.match(menos.texto, /Piernas|Core|Espalda|Hombros/);
    assert.match(menos.texto, /series/);

    const series = responderConsulta("¿Cuántas series llevo esta semana?", datos, { hoy: HOY });
    assert.equal(series.tipo, "series-semana");
    assert.match(series.texto, /5 series efectivas/);
    assert.match(series.texto, /Pecho: 3/);
});

test("propone músculos a mejorar sin inventar percentiles", () => {
    const respuesta = responderConsulta("¿Qué ejercicio debería mejorar?", crearDatos(), { hoy: HOY });
    assert.equal(respuesta.tipo, "mejorar");
    assert.match(respuesta.texto, /referencia orientativa|10 series semanales/);
});

test("responde sobre progreso general, racha y rangos con datos reales", () => {
    const datos = crearDatos();
    const progreso = responderConsulta("¿Cómo voy con mi progreso?", datos, { hoy: HOY });
    assert.equal(progreso.tipo, "progreso");
    assert.match(progreso.texto, /2 entrenamientos/);

    const racha = responderConsulta("¿Cómo va mi racha y mi XP?", datos, { hoy: HOY });
    assert.equal(racha.tipo, "racha");
    assert.match(racha.texto, /Nivel/);

    const rangos = responderConsulta("¿Cuál es mi rango?", datos, { hoy: HOY });
    assert.equal(rangos.tipo, "rangos");
    assert.match(rangos.texto, /umbrales internos|no son percentiles/);
});

test("rechaza preguntas médicas o de genética con un aviso claro", () => {
    const datos = crearDatos();
    const dolor = responderConsulta("Me duele el hombro, ¿qué lesión tengo?", datos, { hoy: HOY });
    assert.equal(dolor.tipo, "seguridad");
    assert.match(dolor.texto, /No soy un profesional sanitario/);

    const foto = responderConsulta("¿Mi genética es buena según mi foto?", datos, { hoy: HOY });
    assert.equal(foto.tipo, "seguridad");
    assert.match(foto.texto, /fotos|genética/);
});
