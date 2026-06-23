/* ================================================================
   JUEGO DE MEMORIA ACCESIBLE — script.js
   Características:
   - Navegación por teclado (flechas + Enter / Espacio)
   - Feedback sonoro (volteo, acierto, error, victoria)
   - Síntesis de voz (Web Speech API)
   - Múltiples modos de accesibilidad
   - Temas de cartas (animales, frutas, formas, números, letras)
   - Persistencia de preferencias en localStorage
   - Reducción de movimiento respetada
   ================================================================ */

/* ========================================== */
/* ESTADO GLOBAL                              */
/* ========================================== */
const estado = {
    cartas: [],
    cartasVolteadas: [],
    cartasAcertadas: 0,
    intentos: 0,
    bloqueado: false,       // evitar doble click durante animación
    focoActual: 0,          // índice de la carta con foco de teclado
    totalPares: 0,
};

/* ========================================== */
/* REFERENCIAS AL DOM                         */
/* ========================================== */
const tablero          = document.getElementById("tablero");
const mensajeEstado    = document.getElementById("mensaje-estado");
const contadorPares    = document.getElementById("contador-pares");
const contadorIntentos = document.getElementById("contador-intentos");
const btnNuevoJuego    = document.getElementById("nuevo-juego");
const btnJugarOtraVez  = document.getElementById("jugar-otra-vez");
const victoriaOverlay  = document.getElementById("victoria-overlay");
const victoriaTexto    = document.getElementById("victoria-texto");
const victoriaPuntaje  = document.getElementById("victoria-puntaje");

/* Controles de accesibilidad */
const ctrlTamanoCartas   = document.getElementById("tamano-cartas");
const ctrlAltoContraste  = document.getElementById("alto-contraste");
const ctrlDaltonismo     = document.getElementById("modo-daltonismo");
const ctrlSonido         = document.getElementById("sonido-activado");
const ctrlVoz            = document.getElementById("voz-activada");
const ctrlVelocidadVoz   = document.getElementById("velocidad-voz");
const ctrlDificultad     = document.getElementById("dificultad");
const ctrlTema           = document.getElementById("tema");
const spanTamano         = document.getElementById("tamano-valor");
const spanVelocidad      = document.getElementById("velocidad-valor");

/* ========================================== */
/* SÍNTESIS DE VOZ                            */
/* ========================================== */
function hablar(texto) {
    if (!ctrlVoz.checked) return;
    // Cancelar cualquier narración en curso para evitar colas
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(texto);
    utterance.lang = "es-MX";
    utterance.rate = parseFloat(ctrlVelocidadVoz.value);
    utterance.pitch = 1.1;
    speechSynthesis.speak(utterance);
}

/* ========================================== */
/* SONIDOS (generados con Web Audio API)      */
/* ========================================== */
let audioCtx = null;

function obtenerAudioCtx() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
}

function reproducirSonido(frecuencia, duracion, tipo = "sine", ganancia = 0.3) {
    if (!ctrlSonido.checked) return;
    try {
        const ctx = obtenerAudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tipo;
        osc.frequency.setValueAtTime(frecuencia, ctx.currentTime);
        gain.gain.setValueAtTime(ganancia, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duracion);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + duracion);
    } catch (e) {
        // Silencioso — el sonido es opcional
    }
}

function sonidoVoltear()  { reproducirSonido(600, 0.12, "sine", 0.25); }
function sonidoAcierto()  { reproducirSonido(880, 0.15, "triangle", 0.4); setTimeout(() => reproducirSonido(1100, 0.2, "triangle", 0.4), 150); }
function sonidoError()    { reproducirSonido(180, 0.3, "square", 0.2); }
function sonidoVictoria() {
    [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => reproducirSonido(f, 0.4, "triangle", 0.5), i * 180);
    });
}

/* ========================================== */
/* TEMAS DE CARTAS                            */
/* ========================================== */
const temas = {
    animales: [
        { contenido: "🐶", nombre: "perro" },
        { contenido: "🐱", nombre: "gato" },
        { contenido: "🐘", nombre: "elefante" },
        { contenido: "🦁", nombre: "león" },
        { contenido: "🐸", nombre: "rana" },
        { contenido: "🐧", nombre: "pingüino" },
    ],
    frutas: [
        { contenido: "🍎", nombre: "manzana roja" },
        { contenido: "🍌", nombre: "plátano" },
        { contenido: "🍇", nombre: "uvas" },
        { contenido: "🍊", nombre: "naranja" },
        { contenido: "🍓", nombre: "fresa" },
        { contenido: "🥝", nombre: "kiwi" },
    ],
    formas: [
        { contenido: "🔴", nombre: "círculo rojo" },
        { contenido: "🔵", nombre: "círculo azul" },
        { contenido: "🟨", nombre: "cuadrado amarillo" },
        { contenido: "🟩", nombre: "cuadrado verde" },
        { contenido: "🔺", nombre: "triángulo rojo" },
        { contenido: "⭐", nombre: "estrella amarilla" },
    ],
    numeros: [
        { contenido: "1️⃣", nombre: "número uno" },
        { contenido: "2️⃣", nombre: "número dos" },
        { contenido: "3️⃣", nombre: "número tres" },
        { contenido: "4️⃣", nombre: "número cuatro" },
        { contenido: "5️⃣", nombre: "número cinco" },
        { contenido: "6️⃣", nombre: "número seis" },
    ],
    letras: [
        { contenido: "🅰️", nombre: "letra A" },
        { contenido: "🅱️", nombre: "letra B" },
        { contenido: "©️", nombre: "letra C" },
        { contenido: "🇩", nombre: "letra D" },
        { contenido: "🇪", nombre: "letra E" },
        { contenido: "🇫", nombre: "letra F" },
    ],
};

/* ========================================== */
/* CREAR TABLERO                              */
/* ========================================== */
function barajar(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function crearTablero() {
    const numCartas = parseInt(ctrlDificultad.value);
    const temaActual = temas[ctrlTema.value];
    const numPares = Math.min(numCartas / 2, temaActual.length);

    // Seleccionar pares para este tablero
    const seleccion = temaActual.slice(0, numPares);

    // Duplicar y barajar
    let pares = [...seleccion, ...seleccion];
    pares = barajar(pares);

    estado.cartas = pares;
    estado.cartasVolteadas = [];
    estado.cartasAcertadas = 0;
    estado.intentos = 0;
    estado.bloqueado = false;
    estado.focoActual = 0;
    estado.totalPares = numPares;

    // Limpiar tablero
    tablero.innerHTML = "";
    contadorPares.textContent = "0";
    contadorIntentos.textContent = "0";
    mensajeEstado.textContent = `Encuentra los ${numPares} pares iguales`;

    // Crear cada carta
    pares.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "card";
        card.setAttribute("role", "gridcell");
        card.setAttribute("aria-label", `Carta ${index + 1}, boca abajo`);
        card.setAttribute("aria-pressed", "false");
        card.setAttribute("tabindex", "0");
        card.dataset.index = index;
        card.dataset.nombre = item.nombre;

        card.innerHTML = `
            <div class="card-inner">
                <div class="card-back" aria-hidden="true">?</div>
                <div class="card-front" aria-hidden="true">${item.contenido}</div>
            </div>
        `;

        // Eventos
        card.addEventListener("click", () => manejarClick(index));
        card.addEventListener("keydown", manejarTecla);

        tablero.appendChild(card);
    });

    // Enfocar primera carta
    enfocarCarta(0);
    activarModoAccesibilidad();
    actualizarTamanoCartas();
}

/* ========================================== */
/* NAVEGACIÓN POR TECLADO                     */
/* ========================================== */
function manejarTecla(e) {
    const cartasDOM = document.querySelectorAll(".card");
    let idx = estado.focoActual;

    switch (e.key) {
        case "ArrowRight":
        case "d":
            e.preventDefault();
            idx = (idx + 1) % cartasDOM.length;
            enfocarCarta(idx);
            break;

        case "ArrowLeft":
        case "a":
            e.preventDefault();
            idx = (idx - 1 + cartasDOM.length) % cartasDOM.length;
            enfocarCarta(idx);
            break;

        case "ArrowDown":
        case "s":
            e.preventDefault();
            // Calcular cuántas cartas por fila según el ancho actual
            {
                const cols = Math.max(2, Math.floor(tablero.clientWidth / (parseInt(ctrlTamanoCartas.value) + 22)));
                idx = Math.min(idx + cols, cartasDOM.length - 1);
                enfocarCarta(idx);
            }
            break;

        case "ArrowUp":
        case "w":
            e.preventDefault();
            {
                const cols = Math.max(2, Math.floor(tablero.clientWidth / (parseInt(ctrlTamanoCartas.value) + 22)));
                idx = Math.max(idx - cols, 0);
                enfocarCarta(idx);
            }
            break;

        case "Enter":
        case " ":
            e.preventDefault();
            manejarClick(idx);
            break;

        default:
            break;
    }
}

function enfocarCarta(idx) {
    const cartasDOM = document.querySelectorAll(".card");
    if (cartasDOM[idx]) {
        cartasDOM[idx].focus();
        estado.focoActual = idx;
    }
}

/* ========================================== */
/* LÓGICA DEL JUEGO                           */
/* ========================================== */
function manejarClick(index) {
    if (estado.bloqueado) return;

    const cartaDOM = document.querySelectorAll(".card")[index];
    if (!cartaDOM) return;
    if (cartaDOM.classList.contains("flipped")) return;
    if (cartaDOM.classList.contains("matched")) return;

    // Voltear
    cartaDOM.classList.add("flipped");
    sonidoVoltear();
    cartaDOM.setAttribute("aria-pressed", "true");

    const item = estado.cartas[index];
    cartaDOM.setAttribute("aria-label", `Carta ${index + 1}, ${item.nombre}`);
    hablar(item.nombre);

    estado.cartasVolteadas.push({ index, item, dom: cartaDOM });

    if (estado.cartasVolteadas.length === 2) {
        estado.intentos++;
        contadorIntentos.textContent = estado.intentos;
        verificarPareja();
    }
}

function verificarPareja() {
    estado.bloqueado = true;
    const [a, b] = estado.cartasVolteadas;

    if (a.item.nombre === b.item.nombre) {
        // ¡Acierto!
        setTimeout(() => {
            a.dom.classList.add("matched");
            b.dom.classList.add("matched");
            a.dom.setAttribute("aria-label", `Carta ${a.index + 1}, ${a.item.nombre} — encontrada`);
            b.dom.setAttribute("aria-label", `Carta ${b.index + 1}, ${b.item.nombre} — encontrada`);

            sonidoAcierto();
            hablar(`¡Encontraste ${a.item.nombre}!`);

            estado.cartasAcertadas++;
            contadorPares.textContent = estado.cartasAcertadas;

            const faltan = estado.totalPares - estado.cartasAcertadas;
            if (faltan === 0) {
                mensajeEstado.textContent = "¡Ganaste!";
                setTimeout(mostrarVictoria, 800);
            } else {
                mensajeEstado.textContent = `¡Bien! ${faltan} ${faltan === 1 ? "par falta" : "pares faltan"}`;
            }

            estado.cartasVolteadas = [];
            estado.bloqueado = false;
        }, 400);

    } else {
        // Error
        setTimeout(() => {
            a.dom.classList.add("error");
            b.dom.classList.add("error");
            sonidoError();

            setTimeout(() => {
                a.dom.classList.remove("flipped", "error");
                b.dom.classList.remove("flipped", "error");
                a.dom.setAttribute("aria-label", `Carta ${a.index + 1}, boca abajo`);
                b.dom.setAttribute("aria-label", `Carta ${b.index + 1}, boca abajo`);
                a.dom.setAttribute("aria-pressed", "false");
                b.dom.setAttribute("aria-pressed", "false");

                estado.cartasVolteadas = [];
                estado.bloqueado = false;

                const faltan = estado.totalPares - estado.cartasAcertadas;
                mensajeEstado.textContent = `${faltan} ${faltan === 1 ? "par falta" : "pares faltan"} — ¡sigue intentando!`;
            }, 600);
        }, 400);
    }
}

/* ========================================== */
/* VICTORIA                                   */
/* ========================================== */
function mostrarVictoria() {
    victoriaTexto.textContent = "🎉 ¡Lo lograste!";
    victoriaPuntaje.textContent = `Encontraste ${estado.totalPares} pares en ${estado.intentos} intentos.`;
    victoriaOverlay.classList.remove("oculto");
    document.getElementById("jugar-otra-vez").focus();
    sonidoVictoria();
    hablar("¡Felicidades! Ganaste el juego.");
}

function ocultarVictoria() {
    victoriaOverlay.classList.add("oculto");
    crearTablero();
    // Enfocar el tablero o la primera carta
    setTimeout(() => enfocarCarta(0), 150);
}

/* ========================================== */
/* MODOS DE ACCESIBILIDAD                     */
/* ========================================== */
function activarModoAccesibilidad() {
    const body = document.body;

    // Alto contraste
    body.classList.toggle("alto-contraste", ctrlAltoContraste.checked);

    // Daltonismo
    body.classList.remove("modo-deuteranopia", "modo-protanopia", "modo-tritanopia");
    if (ctrlDaltonismo.value !== "ninguno") {
        body.classList.add(`modo-${ctrlDaltonismo.value}`);
    }
}

function actualizarTamanoCartas() {
    const tamano = ctrlTamanoCartas.value;
    document.documentElement.style.setProperty("--tamano-carta", `${tamano}px`);
    // Ajustar tamaño de fuente al 40% del tamaño de carta
    document.documentElement.style.setProperty("--tamano-fuente-carta", `${tamano * 0.4}px`);
    spanTamano.textContent = `${tamano}px`;
}

/* ========================================== */
/* PERSISTENCIA DE PREFERENCIAS               */
/* ========================================== */
function guardarPreferencias() {
    const prefs = {
        tamanoCartas: ctrlTamanoCartas.value,
        altoContraste: ctrlAltoContraste.checked,
        daltonismo: ctrlDaltonismo.value,
        sonido: ctrlSonido.checked,
        voz: ctrlVoz.checked,
        velocidadVoz: ctrlVelocidadVoz.value,
        dificultad: ctrlDificultad.value,
        tema: ctrlTema.value,
    };
    localStorage.setItem("memoria-accesible-prefs", JSON.stringify(prefs));
}

function cargarPreferencias() {
    try {
        const guardadas = JSON.parse(localStorage.getItem("memoria-accesible-prefs"));
        if (!guardadas) return;

        if (guardadas.tamanoCartas) ctrlTamanoCartas.value = guardadas.tamanoCartas;
        if (guardadas.altoContraste !== undefined) ctrlAltoContraste.checked = guardadas.altoContraste;
        if (guardadas.daltonismo) ctrlDaltonismo.value = guardadas.daltonismo;
        if (guardadas.sonido !== undefined) ctrlSonido.checked = guardadas.sonido;
        if (guardadas.voz !== undefined) ctrlVoz.checked = guardadas.voz;
        if (guardadas.velocidadVoz) ctrlVelocidadVoz.value = guardadas.velocidadVoz;
        if (guardadas.dificultad) ctrlDificultad.value = guardadas.dificultad;
        if (guardadas.tema) ctrlTema.value = guardadas.tema;

        actualizarTamanoCartas();
        spanVelocidad.textContent = `${ctrlVelocidadVoz.value}x`;
    } catch (e) {
        // localStorage no disponible — ignorar
    }
}

/* ========================================== */
/* EVENT LISTENERS                            */
/* ========================================== */
ctrlTamanoCartas.addEventListener("input", () => {
    actualizarTamanoCartas();
    guardarPreferencias();
});

ctrlAltoContraste.addEventListener("change", () => {
    activarModoAccesibilidad();
    guardarPreferencias();
});

ctrlDaltonismo.addEventListener("change", () => {
    activarModoAccesibilidad();
    guardarPreferencias();
});

ctrlSonido.addEventListener("change", guardarPreferencias);
ctrlVoz.addEventListener("change", guardarPreferencias);

ctrlVelocidadVoz.addEventListener("input", () => {
    spanVelocidad.textContent = `${ctrlVelocidadVoz.value}x`;
    guardarPreferencias();
});

ctrlDificultad.addEventListener("change", () => {
    crearTablero();
    guardarPreferencias();
});

ctrlTema.addEventListener("change", () => {
    crearTablero();
    guardarPreferencias();
});

btnNuevoJuego.addEventListener("click", crearTablero);
btnJugarOtraVez.addEventListener("click", ocultarVictoria);

/* Cerrar overlay de victoria con Escape */
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !victoriaOverlay.classList.contains("oculto")) {
        ocultarVictoria();
    }
});

/* Guardar prefs al cerrar */
window.addEventListener("beforeunload", guardarPreferencias);

/* ========================================== */
/* ARRANQUE                                   */
/* ========================================== */
cargarPreferencias();
actualizarTamanoCartas();
spanVelocidad.textContent = `${ctrlVelocidadVoz.value}x`;
crearTablero();
activarModoAccesibilidad();

/* Activar el AudioContext con la primera interacción (requerido por navegadores) */
document.addEventListener("click", () => {
    if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
    }
}, { once: true });