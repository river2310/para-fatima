/**
 * Motor de música romántica de fondo (piano cálido + pad suave con eco tenue)
 * usando Web Audio API, con soporte opcional para un archivo MP3 personalizado.
 */
window.createRomanticMusicPlayer = function createRomanticMusicPlayer(musicConfig = {}) {
    const targetVolume = typeof musicConfig.volume === 'number' ? musicConfig.volume : 0.42;
    const customUrl = musicConfig.customMusicUrl || null;

    let enabled = musicConfig.enabledByDefault !== false;
    let started = false;
    let isPlaying = false;

    // Modo MP3 opcional
    let audioEl = null;

    // Modo sintetizador romántico (Web Audio API)
    let ctx = null;
    let masterGain = null;
    let reverbSend = null;
    let stepTimer = null;
    let stepIndex = 0;

    // Frecuencias en Hz (escala de Fa mayor / Re menor, cálida y melancólica-romántica)
    const NOTE = {
        F2: 87.31,
        G2: 98.0,
        A2: 110.0,
        Bb2: 116.54,
        C3: 130.81,
        D3: 146.83,
        E3: 164.81,
        F3: 174.61,
        G3: 196.0,
        A3: 220.0,
        Bb3: 233.08,
        C4: 261.63,
        D4: 293.66,
        E4: 329.63,
        F4: 349.23,
        G4: 392.0,
        A4: 440.0,
        Bb4: 466.16,
        C5: 523.25,
        D5: 587.33,
        E5: 659.25,
        F5: 698.46,
    };

    // Progresión romántica de 8 compases (Fmaj7 -> Dm9 -> Bbmaj7 -> C9sus4 -> Dm7 -> Bbmaj7 -> Gm7 -> C7)
    // Cada compás tiene 4 pulsos de corchea lenta (~435ms por paso)
    const MEASURES = [
        {
            pad: [NOTE.F3, NOTE.A3, NOTE.C4, NOTE.E4],
            arp: [NOTE.F2, NOTE.C3, NOTE.A3, NOTE.E4],
            melody: [NOTE.A4, null, NOTE.C5, NOTE.A4],
        },
        {
            pad: [NOTE.D3, NOTE.F3, NOTE.A3, NOTE.E4],
            arp: [NOTE.D3, NOTE.A3, NOTE.E4, NOTE.F4],
            melody: [NOTE.G4, null, NOTE.F4, NOTE.E4],
        },
        {
            pad: [NOTE.Bb2, NOTE.D3, NOTE.F3, NOTE.A3],
            arp: [NOTE.Bb2, NOTE.F3, NOTE.D4, NOTE.A4],
            melody: [NOTE.D4, null, NOTE.F4, NOTE.A4],
        },
        {
            pad: [NOTE.C3, NOTE.G3, NOTE.Bb3, NOTE.D4],
            arp: [NOTE.C3, NOTE.G3, NOTE.D4, NOTE.C4],
            melody: [NOTE.G4, null, null, NOTE.E4],
        },
        {
            pad: [NOTE.D3, NOTE.F3, NOTE.A3, NOTE.C4],
            arp: [NOTE.D3, NOTE.A3, NOTE.C4, NOTE.F4],
            melody: [NOTE.A4, null, NOTE.Bb4, NOTE.A4],
        },
        {
            pad: [NOTE.Bb2, NOTE.D3, NOTE.F3, NOTE.A3],
            arp: [NOTE.Bb2, NOTE.F3, NOTE.A3, NOTE.D4],
            melody: [NOTE.G4, null, NOTE.F4, NOTE.D4],
        },
        {
            pad: [NOTE.G2, NOTE.D3, NOTE.F3, NOTE.Bb3],
            arp: [NOTE.G2, NOTE.D3, NOTE.Bb3, NOTE.F4],
            melody: [NOTE.F4, null, NOTE.G4, NOTE.A4],
        },
        {
            pad: [NOTE.C3, NOTE.E3, NOTE.G3, NOTE.Bb3],
            arp: [NOTE.C3, NOTE.G3, NOTE.Bb3, NOTE.E4],
            melody: [NOTE.G4, null, NOTE.E4, null],
        },
    ];

    function ensureAudioContext() {
        if (ctx) return true;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;

        ctx = new AudioCtx();

        // Ganancia principal
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        masterGain.connect(ctx.destination);

        // Eco suave tipo sala íntima (feedback delay filtrado)
        const delayL = ctx.createDelay(1.0);
        const delayR = ctx.createDelay(1.0);
        delayL.delayTime.value = 0.34;
        delayR.delayTime.value = 0.51;

        const feedbackL = ctx.createGain();
        const feedbackR = ctx.createGain();
        feedbackL.gain.value = 0.28;
        feedbackR.gain.value = 0.24;

        const dampFilter = ctx.createBiquadFilter();
        dampFilter.type = 'lowpass';
        dampFilter.frequency.value = 1750;

        reverbSend = ctx.createGain();
        reverbSend.gain.value = 0.42;

        reverbSend.connect(dampFilter);
        dampFilter.connect(delayL);
        dampFilter.connect(delayR);
        delayL.connect(feedbackL);
        feedbackL.connect(delayR);
        delayR.connect(feedbackR);
        feedbackR.connect(delayL);
        delayL.connect(masterGain);
        delayR.connect(masterGain);

        return true;
    }

    // Nota cálida estilo piano con fieltro (felt piano)
    function playPianoNote(freq, startTime, duration, velocity = 0.14) {
        if (!ctx || !freq) return;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, startTime);

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 2, startTime);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.18, startTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, startTime);
        filter.frequency.exponentialRampToValueAtTime(520, startTime + duration);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(velocity, startTime + 0.03);
        gain.gain.exponentialRampToValueAtTime(velocity * 0.35, startTime + duration * 0.45);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc1.connect(filter);
        osc2.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        gain.connect(reverbSend);

        osc1.start(startTime);
        osc2.start(startTime);
        osc1.stop(startTime + duration + 0.05);
        osc2.stop(startTime + duration + 0.05);
    }

    // Colchón de cuerdas muy suave por compás
    function playWarmPad(freqs, startTime, duration) {
        if (!ctx) return;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(780, startTime);

        const padGain = ctx.createGain();
        padGain.gain.setValueAtTime(0.0001, startTime);
        padGain.gain.linearRampToValueAtTime(0.036, startTime + 0.65);
        padGain.gain.setValueAtTime(0.032, startTime + duration - 0.7);
        padGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        filter.connect(padGain);
        padGain.connect(masterGain);

        freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, startTime);
            osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * 4, startTime);
            osc.connect(filter);
            osc.start(startTime);
            osc.stop(startTime + duration + 0.08);
        });
    }

    function scheduleStep() {
        if (!isPlaying || !ctx) return;

        const measureIdx = Math.floor(stepIndex / 4) % MEASURES.length;
        const beatIdx = stepIndex % 4;
        const measure = MEASURES[measureIdx];
        const now = ctx.currentTime + 0.04;
        const stepSec = 0.48;

        if (beatIdx === 0) {
            playWarmPad(measure.pad, now, stepSec * 4.2);
        }

        const arpFreq = measure.arp[beatIdx];
        if (arpFreq) {
            playPianoNote(arpFreq, now, stepSec * 3.1, beatIdx === 0 ? 0.12 : 0.085);
        }

        const melodyFreq = measure.melody[beatIdx];
        if (melodyFreq) {
            playPianoNote(melodyFreq, now + 0.02, stepSec * 2.8, 0.115);
        }

        stepIndex = (stepIndex + 1) % (MEASURES.length * 4);
    }

    function startSynth() {
        if (!ensureAudioContext()) return;
        if (ctx.state === 'suspended') {
            ctx.resume();
        }
        isPlaying = true;
        started = true;

        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(targetVolume, now + 0.8);

        if (!stepTimer) {
            scheduleStep();
            stepTimer = window.setInterval(scheduleStep, 480);
        }
    }

    function pauseSynth() {
        isPlaying = false;
        if (stepTimer) {
            clearInterval(stepTimer);
            stepTimer = null;
        }
        if (ctx && masterGain) {
            const now = ctx.currentTime;
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
            masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        }
    }

    function startCustomAudio() {
        if (!audioEl) {
            audioEl = new Audio(customUrl);
            audioEl.loop = true;
            audioEl.volume = targetVolume;
        }
        started = true;
        isPlaying = true;
        audioEl.play().catch(() => {
            isPlaying = false;
        });
    }

    function pauseCustomAudio() {
        isPlaying = false;
        if (audioEl) {
            audioEl.pause();
        }
    }

    return {
        // Llamar en la primera interacción del usuario (respeta políticas de autoplay)
        ensureStarted() {
            if (!enabled || isPlaying) return;
            if (customUrl) {
                startCustomAudio();
            } else {
                startSynth();
            }
        },
        setEnabled(nextEnabled) {
            enabled = Boolean(nextEnabled);
            if (enabled) {
                if (customUrl) startCustomAudio();
                else startSynth();
            } else {
                if (customUrl) pauseCustomAudio();
                else pauseSynth();
            }
        },
        isEnabled() {
            return enabled;
        },
        isPlaying() {
            return isPlaying;
        },
        hasStarted() {
            return started;
        },
    };
};
