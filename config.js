/**
 * Configuración personalizable del minijuego de laberinto.
 */
window.MAZE_CONFIG = {
    title: 'Para Fátima',
    subtitle: 'Recorre el laberinto y descubre cada pista antes de llegar a la meta.',

    // Dimensiones del laberinto (números impares >= 9)
    cols: 15,
    rows: 15,

    // Semilla fija para mantener el mismo laberinto (null para aleatorio)
    seed: 202604,

    // Música de fondo:
    // Si dejas customMusicUrl en null, sonará la melodía romántica de piano integrada.
    // Si más adelante agregas un MP3 propio (ej. './musica.mp3'), colócalo aquí.
    music: {
        enabledByDefault: true,
        volume: 0.42,
        customMusicUrl: null,
    },

    // Mensaje inicial antes de comenzar el laberinto
    introModal: {
        tag: 'Para Fátima',
        heading: 'Antes de empezar...',
        message:
            'Estuve pensando toda la noche en ti, en lo que me escribiste, que para ser el primero de la fila primero tienes que ganarte el lugar, y pues aquí estoy en el día 2; haciendo mi luchita.',
        buttonText: 'Comenzar recorrido',
    },

    // Los 2 elementos coleccionables con su ícono SVG y mensaje personalizado
    collectibles: [
        {
            id: 'gustos',
            label: 'Tus gustos',
            accentColor: '#e2b46c',
            badgeTitle: 'Tus gustos',
            heading: 'Tus gustos',
            message:
                'Quiero conocer lo que más te gusta: cuáles son tus flores favoritas, tu comida favorita, qué música te gusta, qué películas te gustan y de qué te gusta hablar.',
            question: null,
        },
        {
            id: 'no_te_gusta',
            label: 'Lo que no te gusta',
            accentColor: '#94a3b8',
            badgeTitle: 'Lo que no te gusta',
            heading: 'Lo que no te gusta',
            message:
                'También me interesa conocer ese aspecto de ti, para que no me llegues a odiar, y sea todo lo contrario.',
            question: null,
        },
    ],

    // Mensaje si llega a la meta antes de recoger todos los elementos
    incompleteGoal: {
        heading: 'Aún faltan pistas por descubrir',
        message: 'Antes de llegar a la meta, recoge en el laberinto lo que todavía te falta:',
        buttonText: 'Seguir explorando',
    },

    // Mensaje final al llegar a la meta
    winModal: {
        heading: 'Para Fátima',
        message:
            'Todo esto porque realmente estoy luchando contra la necesidad de hacerte la mujer más feliz del mundo, y creo que voy perdiendo jajaj. Es por eso que te pido la oportunidad de conocerte y hacerlo realidad.',
        closingNote: null,
        replayButtonText: 'Volver a recorrerlo',
    },
};
