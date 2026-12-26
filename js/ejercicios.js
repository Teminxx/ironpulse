// Biblioteca de ejercicios de IronPulse.
// Criterio de ranking: movimientos con carga externa medible y registro de peso.
// Dominadas y dominadas supinas se registran, pero no puntúan porque el peso
// corporal no permite comparar el 1RM con el peso del usuario.

export const GRUPOS = Object.freeze([
    "Pecho",
    "Espalda",
    "Piernas",
    "Hombros",
    "Bíceps",
    "Tríceps",
    "Core"
]);

// Agrupación usada para el rango muscular y el mapa del cuerpo.
export const GRUPOS_MUSCULARES_RANGO = Object.freeze([
    "Brazos",
    "Pecho",
    "Espalda",
    "Hombros",
    "Piernas",
    "Core"
]);

export const MUSCULO_POR_GRUPO = Object.freeze({
    Pecho: "Pecho",
    Espalda: "Espalda",
    Piernas: "Piernas",
    Hombros: "Hombros",
    Bíceps: "Brazos",
    Tríceps: "Brazos",
    Core: "Core"
});

export const EQUIPAMIENTOS = Object.freeze([
    "Barra",
    "Mancuernas",
    "Máquina",
    "Polea",
    "Peso corporal",
    "Smith",
    "Rueda abdominal"
]);

export const CATEGORIAS = Object.freeze([
    "Empuje",
    "Tirón",
    "Aislamiento",
    "Pierna",
    "Core"
]);

export const DIFICULTADES = Object.freeze(["Principiante", "Intermedio", "Avanzado"]);

// Patrones de movimiento: instrucciones, consejos y errores base que se
// adaptan al equipamiento concreto de cada ejercicio.
const PATRONES = Object.freeze({
    "empuje-horizontal": {
        categoria: "Empuje",
        ilustracion: "empuje-horizontal",
        instrucciones: [
            "Colócate con la espalda estable y los pies firmes en el suelo.",
            "Baja la carga de forma controlada hasta la línea del pecho.",
            "Empuja sin bloquear los codos de golpe y vuelve a la posición inicial."
        ],
        consejos: [
            "Mantén los omóplatos retraídos y el pecho alto durante todo el recorrido.",
            "Controla la bajada en unos 2 segundos para proteger el hombro."
        ],
        errores: [
            "Rebotar la carga contra el pecho.",
            "Abrir demasiado los codos o perder la tensión del tronco."
        ]
    },
    "empuje-inclinado": {
        categoria: "Empuje",
        ilustracion: "empuje-inclinado",
        instrucciones: [
            "Ajusta el banco o la máquina con una inclinación moderada (15-30°).",
            "Baja la carga hacia la parte alta del pecho con los codos a unos 45°.",
            "Empuja hacia arriba y ligeramente hacia dentro sin encoger los hombros."
        ],
        consejos: [
            "No subas la inclinación en exceso para no cargar de más el hombro.",
            "Empieza con cargas moderadas y prioriza el recorrido completo."
        ],
        errores: [
            "Arquear la zona lumbar en exceso.",
            "Bajar solo hasta la mitad del recorrido."
        ]
    },
    "empuje-vertical": {
        categoria: "Empuje",
        ilustracion: "empuje-vertical",
        instrucciones: [
            "Alinea las muñecas con los codos y apoya bien los pies.",
            "Empuja la carga por encima de la cabeza sin sacar la barbilla.",
            "Baja de forma controlada hasta la altura de la barbilla o los hombros."
        ],
        consejos: [
            "Aprieta glúteos y abdomen para evitar compensar con la espalda baja.",
            "Mantén la carga cerca de la cara durante el recorrido."
        ],
        errores: [
            "Arquear la espalda baja para completar la repetición.",
            "Empujar detrás de la cabeza sin movilidad suficiente."
        ]
    },
    apertura: {
        categoria: "Empuje",
        ilustracion: "apertura",
        instrucciones: [
            "Fija una ligera flexión de codos y mantenla constante.",
            "Abre los brazos hasta notar un estiramiento cómodo en el pecho.",
            "Cierra llevando las manos hacia el centro sin chocharlas."
        ],
        consejos: [
            "Piensa en abrazar un tronco en vez de empujar con las manos.",
            "Usa un peso que te permita controlar la fase final del cierre."
        ],
        errores: [
            "Convertir el movimiento en un press flexionando los codos.",
            "Abrir más allá de la movilidad cómoda del hombro."
        ]
    },
    fondos: {
        categoria: "Empuje",
        ilustracion: "empuje-horizontal",
        instrucciones: [
            "Ajusta el asiento o las agarraderas para que el pecho quede libre.",
            "Baja hasta que los hombros queden a la altura de los codos.",
            "Empuja hasta estirar casi por completo los codos."
        ],
        consejos: [
            "Inclina ligeramente el tronco hacia delante si quieres más participación del pecho.",
            "Controla la bajada; no dejes caer el peso de golpe."
        ],
        errores: [
            "Encoger los hombros hacia las orejas.",
            "Bajar demasiado y forzar la cápsula del hombro."
        ]
    },
    "tiron-vertical": {
        categoria: "Tirón",
        ilustracion: "tiron-vertical",
        instrucciones: [
            "Sujeta la barra o agarre con las manos a una anchura cómoda.",
            "Inicia el tirón llevando los codos hacia abajo y hacia el tronco.",
            "Lleva la barra hacia la parte alta del pecho y controla la vuelta."
        ],
        consejos: [
            "Piensa en llevar los codos al bolsillo, no en estirar los brazos.",
            "Evita balancearte hacia atrás para no restar trabajo a la espalda."
        ],
        errores: [
            "Tirar por detrás de la nuca sin movilidad.",
            "Encoger los hombros y usar solo los brazos."
        ]
    },
    "tiron-horizontal": {
        categoria: "Tirón",
        ilustracion: "tiron-horizontal",
        instrucciones: [
            "Adopta una postura estable con el pecho alto y el abdomen activo.",
            "Tira de la carga llevando los codos hacia atrás, pegados al cuerpo.",
            "Junta los omóplatos al final del recorrido y vuelve despacio."
        ],
        consejos: [
            "No uses impulso de la espalda baja para mover el peso.",
            "Mantén la muñeca neutra y el codo en línea con el antebrazo."
        ],
        errores: [
            "Balancear el tronco hacia atrás.",
            "Encoger los hombros en lugar de retraer los omóplatos."
        ]
    },
    pullover: {
        categoria: "Tirón",
        ilustracion: "tiron-vertical",
        instrucciones: [
            "Sujeta la mancuerna o barra con los codos semiflexionados.",
            "Lleva la carga atrás por encima de la cabeza sin forzar el hombro.",
            "Vuelve hasta la vertical usando la espalda y el pecho."
        ],
        consejos: [
            "Mantén las costillas abajo para no arquear la espalda.",
            "Prioriza el recorrido amplio y controlado."
        ],
        errores: [
            "Flexionar y extender los codos como si fuera un press francés.",
            "Bajar más de lo que permite la movilidad del hombro."
        ]
    },
    curl: {
        categoria: "Aislamiento",
        ilustracion: "curl",
        instrucciones: [
            "Coloca los codos cerca del tronco y fija los hombros.",
            "Flexiona los codos subiendo la carga sin balancear el cuerpo.",
            "Baja despacio hasta estirar casi por completo el bíceps."
        ],
        consejos: [
            "No adelantes los codos para terminar la repetición.",
            "Aprieta el bíceps un instante arriba sin perder la tensión."
        ],
        errores: [
            "Usar impulso de cadera o espalda.",
            "Hacer un recorrido parcial y acumular tensión en el codo."
        ]
    },
    "extension-triceps": {
        categoria: "Aislamiento",
        ilustracion: "extension-triceps",
        instrucciones: [
            "Fija los codos apuntando al frente o ligeramente hacia fuera.",
            "Extiende los codos hasta estirar el tríceps sin bloquear de golpe.",
            "Vuelve de forma controlada hasta la flexión cómoda."
        ],
        consejos: [
            "Mantén los codos quietos durante todo el movimiento.",
            "Usa un rango de reps moderado y prioriza la técnica."
        ],
        errores: [
            "Abrir los codos hacia los lados.",
            "Balancear el torso para empujar la carga."
        ]
    },
    "elevacion-lateral": {
        categoria: "Aislamiento",
        ilustracion: "elevacion-lateral",
        instrucciones: [
            "Parte con los brazos a los lados y una ligera flexión de codos.",
            "Eleva hasta la altura de los hombros sin encoger el trapecio.",
            "Baja controlando la carga y manteniendo la tensión."
        ],
        consejos: [
            "Dirige el movimiento con los codos, no con las manos.",
            "Usa cargas ligeras y series limpias: el deltoides lateral responde al control."
        ],
        errores: [
            "Balancear el cuerpo para elevar más peso.",
            "Subir por encima de los hombros encogiendo el cuello."
        ]
    },
    "posterior-hombro": {
        categoria: "Aislamiento",
        ilustracion: "apertura",
        instrucciones: [
            "Inclina el tronco o apoya el pecho en el banco según el ejercicio.",
            "Abre los brazos hacia atrás dirigiendo el movimiento con los codos.",
            "Junta suavemente las escápulas y vuelve sin soltar la tensión."
        ],
        consejos: [
            "Mantén los codos ligeramente flexionados y fijos.",
            "Trabaja con cargas moderadas y evita encoger los hombros."
        ],
        errores: [
            "Tirar con la espalda baja balanceando el tronco.",
            "Convertir el gesto en un remo usando demasiado bíceps."
        ]
    },
    sentadilla: {
        categoria: "Pierna",
        ilustracion: "sentadilla",
        instrucciones: [
            "Coloca los pies a una anchura cómoda y activa el abdomen.",
            "Baja sentando la cadera entre los pies manteniendo las rodillas alineadas.",
            "Empuja con todo el pie para volver arriba sin perder la posición."
        ],
        consejos: [
            "Desciende hasta donde puedas mantener la espalda neutra.",
            "Empuja las rodillas ligeramente hacia fuera al bajar."
        ],
        errores: [
            "Dejar caer las rodillas hacia dentro.",
            "Levantar los talones o redondear la espalda baja."
        ]
    },
    prensa: {
        categoria: "Pierna",
        ilustracion: "prensa",
        instrucciones: [
            "Apoya bien la espalda y la cadera en el respaldo.",
            "Baja la plataforma flexionando las rodillas hasta un ángulo cómodo.",
            "Empuja con los pies sin bloquear las rodillas de golpe."
        ],
        consejos: [
            "Mantén los pies completos en la plataforma.",
            "No bajes tanto como para que la cadera se despegue del asiento."
        ],
        errores: [
            "Bloquear las rodillas al final del recorrido.",
            "Empujar con las puntas de los pies."
        ]
    },
    "extension-cuadriceps": {
        categoria: "Pierna",
        ilustracion: "extension-cuadriceps",
        instrucciones: [
            "Ajusta el rodillo sobre los tobillos y alinea las rodillas con el eje.",
            "Extiende las piernas hasta estirar el cuádriceps sin golpear.",
            "Baja de forma controlada hasta la flexión inicial."
        ],
        consejos: [
            "Mantén la cadera pegada al asiento.",
            "Evita impulso: el movimiento debe ser lento y constante."
        ],
        errores: [
            "Lanzar el peso con un tirón de cadera.",
            "Soltar la carga de golpe en la bajada."
        ]
    },
    "curl-femoral": {
        categoria: "Pierna",
        ilustracion: "curl-femoral",
        instrucciones: [
            "Coloca el rodillo sobre el tobillo o la parte baja de la pantorrilla.",
            "Flexiona las rodillas llevando los talones hacia los glúteos.",
            "Vuelve despacio manteniendo la cadera estable."
        ],
        consejos: [
            "Aprieta los isquios al final de la flexión.",
            "No levantes la cadera del banco para ayudar."
        ],
        errores: [
            "Balancear el peso con impulso.",
            "Flexionar solo la mitad del recorrido."
        ]
    },
    "hip-thrust": {
        categoria: "Pierna",
        ilustracion: "hip-thrust",
        instrucciones: [
            "Apoya la espalda alta en el banco y los pies firmes a la anchura de la cadera.",
            "Empuja la cadera hacia arriba hasta alinear hombros, cadera y rodillas.",
            "Aprieta glúteos arriba y baja de forma controlada."
        ],
        consejos: [
            "Mantén la barbilla recogida y las costillas abajo.",
            "Empuja con los talones para sentir más el glúteo."
        ],
        errores: [
            "Hiperextender la espalda baja arriba.",
            "Colocar los pies demasiado lejos y sentir solo los isquios."
        ]
    },
    gemelos: {
        categoria: "Pierna",
        ilustracion: "gemelos",
        instrucciones: [
            "Apoya la parte delantera del pie y deja el talón libre para bajar.",
            "Sube todo lo posible por la punta de los dedos y aguanta arriba.",
            "Baja despacio hasta un estiramiento cómodo del gemelo."
        ],
        consejos: [
            "Haz una pausa breve arriba y abajo.",
            "Prioriza un recorrido completo antes que una carga muy alta."
        ],
        errores: [
            "Rebotar con el talón.",
            "Hacer repeticiones muy rápidas y cortas."
        ]
    },
    core: {
        categoria: "Core",
        ilustracion: "core",
        instrucciones: [
            "Coloca el cuerpo en una posición estable y activa el abdomen.",
            "Controla el movimiento sin arquear la zona lumbar.",
            "Vuelve despacio manteniendo la tensión durante todo el recorrido."
        ],
        consejos: [
            "Piensa en acercar las costillas a la pelvis.",
            "Prioriza el control y la respiración frente a la velocidad."
        ],
        errores: [
            "Tirar con impulso o balancear el cuerpo.",
            "Arquear la espalda baja o sacar la barbilla."
        ]
    }
});

function crearEjercicio(id, nombre, grupo, equipamiento, patron, extra = {}) {
    const base = PATRONES[patron];
    const cue = extra.cue ?? "";

    return Object.freeze({
        id,
        nombre,
        grupo,
        rankeable: extra.rankeable !== undefined ? extra.rankeable : true,
        equipamiento,
        patron,
        tipo: base.categoria,
        dificultad: extra.dificultad ?? "Intermedio",
        musculosSecundarios: Object.freeze(extra.secundarios ?? []),
        descripcion: extra.descripcion ?? `${nombre}: ejercicio de ${GrupoLegible(grupo)} con ${equipamiento.toLowerCase()}.`,
        instrucciones: Object.freeze([...base.instrucciones, ...(cue ? [cue] : [])]),
        consejos: Object.freeze(base.consejos),
        errores: Object.freeze(base.errores),
        ilustracion: base.ilustracion,
        asistido: Boolean(extra.asistido)
    });
}

function GrupoLegible(grupo) {
    return grupo.toLowerCase();
}

export const BIBLIOTECA_EJERCICIOS = Object.freeze([
    // Pecho
    crearEjercicio("aperturas-maquina", "Aperturas en máquina", "Pecho", "Máquina", "apertura", {
        dificultad: "Principiante",
        secundarios: ["Hombros"],
        descripcion: "Aislamiento de pecho en máquina, ideal para controlar el recorrido y buscar congestión sin estabilizar peso libre."
    }),
    crearEjercicio("aperturas-mancuernas", "Aperturas con mancuernas", "Pecho", "Mancuernas", "apertura", {
        dificultad: "Intermedio",
        secundarios: ["Hombros"],
        cue: "Apoya la espalda en un banco plano y evita bajar los codos por debajo de la línea del banco."
    }),
    crearEjercicio("press-inclinado-maquina", "Press inclinado en máquina", "Pecho", "Máquina", "empuje-inclinado", {
        dificultad: "Principiante",
        secundarios: ["Hombros", "Tríceps"],
        descripcion: "Press guiado con inclinación que enfatiza la porción superior del pectoral con una trayectoria estable."
    }),
    crearEjercicio("press-inclinado-mancuernas", "Press inclinado con mancuernas", "Pecho", "Mancuernas", "empuje-inclinado", {
        secundarios: ["Hombros", "Tríceps"],
        cue: "Deja que las mancuernas se acerquen ligeramente arriba sin perder la trayectoria."
    }),
    crearEjercicio("press-pecho-maquina", "Press plano en máquina", "Pecho", "Máquina", "empuje-horizontal", {
        dificultad: "Principiante",
        secundarios: ["Hombros", "Tríceps"]
    }),
    crearEjercicio("press-banca-mancuernas", "Press plano con mancuernas", "Pecho", "Mancuernas", "empuje-horizontal", {
        secundarios: ["Hombros", "Tríceps"],
        cue: "Ajusta los omóplatos hacia abajo y atrás antes de la primera repetición."
    }),
    crearEjercicio("press-banca", "Press banca", "Pecho", "Barra", "empuje-horizontal", {
        secundarios: ["Hombros", "Tríceps"],
        descripcion: "Ejercicio básico de empuje horizontal con barra. Permite mover mucha carga y medir tu fuerza de pecho."
    }),
    crearEjercicio("cruces-polea", "CrossOver", "Pecho", "Polea", "apertura", {
        secundarios: ["Hombros"],
        cue: "Da un paso al frente para que la polea trabaje desde el inicio del recorrido."
    }),
    crearEjercicio("fondos", "Fondos en máquina", "Pecho", "Máquina", "fondos", {
        secundarios: ["Tríceps", "Hombros"]
    }),

    // Espalda
    crearEjercicio("jalon-al-pecho", "Jalón al pecho con barra", "Espalda", "Polea", "tiron-vertical", {
        secundarios: ["Bíceps", "Hombros"],
        descripcion: "Tirón vertical en polea alta para trabajar el dorsal ancho con un recorrido controlado."
    }),
    crearEjercicio("jalon-cerrado", "Jalón al pecho agarre cerrado", "Espalda", "Polea", "tiron-vertical", {
        secundarios: ["Bíceps"],
        cue: "Mantén el agarre neutro y lleva los codos hacia abajo sin encoger los hombros."
    }),
    crearEjercicio("remo-sentado-cerrado", "Remo sentado agarre cerrado", "Espalda", "Polea", "tiron-horizontal", {
        secundarios: ["Bíceps"],
        cue: "Evita balancearte; deja que la polea regrese despacio hasta estirar la espalda alta."
    }),
    crearEjercicio("remo-sentado-amplio", "Remo sentado agarre amplio", "Espalda", "Polea", "tiron-horizontal", {
        secundarios: ["Bíceps", "Hombros"],
        cue: "Lleva la barra hacia la parte baja del pecho con los codos abiertos moderadamente."
    }),
    crearEjercicio("remo-t", "Remo en T", "Espalda", "Barra", "tiron-horizontal", {
        secundarios: ["Bíceps"],
        descripcion: "Remo con barra T que carga el espesor de la espalda desde un apoyo estable."
    }),
    crearEjercicio("jalon-maquina", "Jalón en máquina", "Espalda", "Máquina", "tiron-vertical", {
        dificultad: "Principiante",
        secundarios: ["Bíceps"]
    }),
    crearEjercicio("remo-mancuerna", "Remo con mancuernas", "Espalda", "Mancuernas", "tiron-horizontal", {
        secundarios: ["Bíceps"],
        cue: "Apoya una rodilla y una mano en el banco para estabilizar el tronco."
    }),
    crearEjercicio("dominadas-supinas", "Dominadas supinas", "Espalda", "Peso corporal", "tiron-vertical", {
        dificultad: "Avanzado",
        rankeable: false,
        secundarios: ["Bíceps"],
        descripcion: "Dominadas con agarre supino. Se registran como trabajo de fuerza, pero no puntúan en rangos porque dependen del peso corporal."
    }),
    crearEjercicio("dominadas", "Dominadas", "Espalda", "Peso corporal", "tiron-vertical", {
        dificultad: "Avanzado",
        rankeable: false,
        secundarios: ["Bíceps"],
        descripcion: "Tirón vertical con peso corporal. No puntúa en rangos por la dificultad de comparar el 1RM con el peso del usuario."
    }),
    crearEjercicio("dominadas-asistidas", "Dominadas asistidas", "Espalda", "Máquina", "tiron-vertical", {
        dificultad: "Principiante",
        rankeable: false,
        asistido: true,
        secundarios: ["Bíceps"],
        descripcion: "Dominadas en máquina con contrapeso de asistencia. En la progresión se registra la asistencia: bajar el peso de ayuda equivale a progresar."
    }),
    crearEjercicio("face-pull", "Facepull", "Espalda", "Polea", "tiron-horizontal", {
        dificultad: "Principiante",
        secundarios: ["Hombros"],
        descripcion: "Tirón en polea hacia la cara que refuerza la parte posterior del hombro y la postura."
    }),
    crearEjercicio("remo-maquina", "Remo en máquina", "Espalda", "Máquina", "tiron-horizontal", {
        dificultad: "Principiante",
        secundarios: ["Bíceps"]
    }),
    crearEjercicio("pullover-mancuerna", "Pull over", "Espalda", "Mancuernas", "pullover", {
        secundarios: ["Pecho"],
        descripcion: "Extensión de hombro con mancuerna que trabaja dorsal y serrato con un recorrido amplio."
    }),

    // Bíceps
    crearEjercicio("curl-martillo", "Curl martillo", "Bíceps", "Mancuernas", "curl", {
        dificultad: "Principiante",
        secundarios: ["Antebrazo"]
    }),
    crearEjercicio("curl-banco-inclinado", "Curl en banco inclinado", "Bíceps", "Mancuernas", "curl", {
        secundarios: ["Antebrazo"],
        cue: "Deja los brazos colgando detrás del tronco para estirar el bíceps en la posición inicial."
    }),
    crearEjercicio("curl-predicador", "Curl predicador", "Bíceps", "Barra", "curl", {
        secundarios: ["Antebrazo"],
        cue: "Apoya los tríceps en el banco y no despegues los codos al subir."
    }),
    crearEjercicio("curl-polea", "Curl en polea", "Bíceps", "Polea", "curl", {
        dificultad: "Principiante",
        secundarios: ["Antebrazo"]
    }),
    crearEjercicio("curl-barra-z", "Curl con barra Z", "Bíceps", "Barra", "curl", {
        secundarios: ["Antebrazo"]
    }),

    // Tríceps
    crearEjercicio("jalon-tras-nuca", "Jalón tras nuca", "Tríceps", "Polea", "extension-triceps", {
        secundarios: ["Hombros"],
        cue: "Mantén los codos cerca de la cabeza y evita abrirlos hacia los lados."
    }),
    crearEjercicio("extension-triceps-polea", "Extensión de tríceps", "Tríceps", "Polea", "extension-triceps", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("press-frances", "Press francés", "Tríceps", "Barra", "extension-triceps", {
        secundarios: ["Hombros"],
        cue: "Baja la barra hacia la frente manteniendo los codos apuntando al techo."
    }),
    crearEjercicio("extension-unilateral", "Extensión unilateral", "Tríceps", "Polea", "extension-triceps", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("katana", "Katana", "Tríceps", "Polea", "extension-triceps", {
        secundarios: ["Hombros"],
        descripcion: "Extensión de tríceps en polea con un ángulo que acompaña la posición del hombro."
    }),

    // Hombros
    crearEjercicio("elevaciones-laterales", "Elevaciones laterales con mancuerna", "Hombros", "Mancuernas", "elevacion-lateral", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("elevaciones-laterales-maquina", "Elevaciones laterales en máquina", "Hombros", "Máquina", "elevacion-lateral", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("press-militar", "Press militar", "Hombros", "Barra", "empuje-vertical", {
        secundarios: ["Tríceps"],
        descripcion: "Empuje vertical de pie con barra para desarrollar fuerza y estabilidad de hombros."
    }),
    crearEjercicio("pajaros", "Pájaros", "Hombros", "Mancuernas", "posterior-hombro", {
        dificultad: "Principiante",
        secundarios: ["Espalda"]
    }),

    // Piernas
    crearEjercicio("sentadilla-smith", "Sentadilla en Smith", "Piernas", "Smith", "sentadilla", {
        secundarios: ["Glúteos"],
        descripcion: "Sentadilla guiada en máquina Smith. Permite concentrarte en la profundidad y la fuerza de piernas."
    }),
    crearEjercicio("prensa-piernas", "Prensa", "Piernas", "Máquina", "prensa", {
        dificultad: "Principiante",
        secundarios: ["Glúteos"],
        descripcion: "Prensa inclinada de piernas para mover cargas altas con el tronco apoyado."
    }),
    crearEjercicio("extension-piernas", "Extensión de cuádriceps", "Piernas", "Máquina", "extension-cuadriceps", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("curl-femoral", "Curl femoral tumbado", "Piernas", "Máquina", "curl-femoral", {
        dificultad: "Principiante",
        secundarios: []
    }),
    crearEjercicio("curl-femoral-sentado", "Curl femoral sentado", "Piernas", "Máquina", "curl-femoral", {
        dificultad: "Principiante",
        secundarios: [],
        cue: "Mantén la espalda apoyada y evita que la cadera se levante al flexionar."
    }),
    crearEjercicio("hip-thrust", "Hip thrust", "Piernas", "Barra", "hip-thrust", {
        secundarios: ["Isquios", "Core"],
        descripcion: "Empuje de cadera con apoyo en banco, el ejercicio más directo para fuerza y volumen de glúteo."
    }),
    crearEjercicio("sentadilla-hacka", "Sentadilla hacka", "Piernas", "Máquina", "sentadilla", {
        secundarios: ["Glúteos"],
        descripcion: "Sentadilla en máquina hacka con espalda apoyada y recorrido guiado para cargar cuádriceps."
    }),
    crearEjercicio("gemelos-sentados", "Gemelos sentados", "Piernas", "Máquina", "gemelos", {
        dificultad: "Principiante",
        secundarios: []
    }),

    // Core (nuevo)
    crearEjercicio("crunch-maquina", "Crunch en máquina", "Core", "Máquina", "core", {
        dificultad: "Principiante",
        secundarios: [],
        descripcion: "Flexión de tronco en máquina con carga externa medible para trabajar el recto abdominal."
    }),
    crearEjercicio("elevacion-piernas-polea", "Elevación de piernas en polea", "Core", "Polea", "core", {
        secundarios: ["Cadera"],
        descripcion: "Elevación de piernas con carga en polea que trabaja abdomen y flexores de cadera manteniendo el tronco estable."
    }),
    crearEjercicio("rueda-abdominal", "Rueda abdominal", "Core", "Rueda abdominal", "core", {
        dificultad: "Avanzado",
        secundarios: ["Espalda"],
        descripcion: "Pliometría anti-extensión de core con rueda abdominal cargada."
    })
]);

export function normalizarNombre(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es-ES")
        .trim()
        .replace(/\s+/g, " ");
}

export function esGrupoValido(grupo) {
    return GRUPOS.includes(grupo);
}

export function esEquipamientoValido(equipamiento) {
    return EQUIPAMIENTOS.includes(equipamiento);
}

export function obtenerEjercicio(ejercicioId, ejerciciosPropios = []) {
    return BIBLIOTECA_EJERCICIOS.find((ejercicio) => ejercicio.id === ejercicioId)
        ?? ejerciciosPropios.find((ejercicio) => ejercicio.id === ejercicioId)
        ?? null;
}

export function obtenerTodosLosEjercicios(ejerciciosPropios = []) {
    return [...BIBLIOTECA_EJERCICIOS, ...ejerciciosPropios];
}

export function obtenerAlternativas(ejercicioId, ejerciciosPropios = [], limite = 6) {
    const todos = obtenerTodosLosEjercicios(ejerciciosPropios);
    const origen = todos.find((ejercicio) => ejercicio.id === ejercicioId);

    if (!origen) {
        return [];
    }

    return todos
        .filter((ejercicio) => ejercicio.id !== ejercicioId && ejercicio.grupo === origen.grupo)
        .map((ejercicio) => {
            let puntuacion = 0;
            if (origen.patron && ejercicio.patron === origen.patron) puntuacion += 2;
            if (origen.equipamiento && ejercicio.equipamiento === origen.equipamiento) puntuacion += 1;
            if (Boolean(ejercicio.rankeable) === Boolean(origen.rankeable)) puntuacion += 1;
            if (ejercicio.grupo === "Bíceps" || ejercicio.grupo === "Tríceps") puntuacion += 1;
            return { ejercicio, puntuacion };
        })
        .sort((a, b) => (
            b.puntuacion - a.puntuacion
            || a.ejercicio.nombre.localeCompare(b.ejercicio.nombre, "es")
        ))
        .slice(0, limite)
        .map((item) => item.ejercicio);
}

export function generarIdEjercicio(nombre, ejerciciosExistentes = []) {
    const base = normalizarNombre(nombre)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 42) || "ejercicio";
    const ids = new Set(ejerciciosExistentes.map((ejercicio) => ejercicio.id));
    let id = `propio-${base}`;
    let sufijo = 2;

    while (ids.has(id)) {
        id = `propio-${base}-${sufijo}`;
        sufijo += 1;
    }

    return id;
}
