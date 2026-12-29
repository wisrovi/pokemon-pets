/**
 * Zero-byte procedural WebAudio synthesizer for wPokemon v2.0.0 SFX & soft Lo-Fi notes.
 */
(function initWPokemonAudioSynth(globalScope) {
    let audioCtx = null;

    function getContext() {
        if (typeof window === 'undefined') { return null; }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) { return null; }
        if (!audioCtx) {
            audioCtx = new Ctx();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    }

    function playTone(freq, durationSec, type, gainPeak) {
        const ctx = getContext();
        if (!ctx) { return; }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak || 0.05, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
    }

    globalScope.WPokemonAudioSynth = {
        playChargeReady: () => {
            playTone(523.25, 0.09, 'triangle', 0.04);
            setTimeout(() => playTone(659.25, 0.11, 'triangle', 0.04), 80);
        },
        playHit: () => playTone(196.0, 0.08, 'square', 0.03),
        playVictory: () => {
            playTone(523.25, 0.1, 'triangle', 0.04);
            setTimeout(() => playTone(659.25, 0.1, 'triangle', 0.04), 90);
            setTimeout(() => playTone(783.99, 0.18, 'triangle', 0.05), 180);
        },
    };
}(typeof window !== 'undefined' ? window : globalThis));
