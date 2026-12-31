/**
 * Moteur audio local (Web Audio API) — zéro fichier externe, fonctionne hors-ligne et sur mobile/APK.
 * Gère :
 *  - le bruit blanc doux (filtré passe-bas) pendant les sessions de travail hors langues ;
 *  - l'alarme sonore + notification native pour les rappels et fins de session.
 */
export class AudioEngine {
    static _ctx = null;
    static _noiseSource = null;
    static _noiseGain = null;
    static _playing = false;

    static _getContext() {
        if (typeof window === 'undefined') return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!AudioEngine._ctx || AudioEngine._ctx.state === 'closed') {
            AudioEngine._ctx = new AudioCtx();
        }
        if (AudioEngine._ctx.state === 'suspended' && typeof AudioEngine._ctx.resume === 'function') {
            AudioEngine._ctx.resume().catch(() => {});
        }
        return AudioEngine._ctx;
    }

    /** Détermine si une tâche / session appartient au domaine des langues. */
    static isLanguageSession(session) {
        if (!session) return false;
        const type = String(session.type || session.category || session.domain || '').toLowerCase();
        if (type === 'langue' || type === 'language' || type === 'languages' || type === 'langues') {
            return true;
        }
        if (session.languageId) return true;
        const title = String(session.title || session.name || '').toLowerCase();
        return /\b(langue|language|anglais|english|russe|russian|espagnol|spanish|allemand|german|vocabulaire|bbc 6 minute|prononciation)\b/.test(title);
    }

    /** Démarre un bruit blanc doux et filtré (hors-ligne, sans MP3). */
    static startWhiteNoise(volume = 0.08) {
        if (AudioEngine._playing) return true;
        try {
            const ctx = AudioEngine._getContext();
            if (!ctx) return false;

            const bufferSize = ctx.sampleRate * 2;
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }

            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 900;

            const gain = ctx.createGain();
            gain.gain.value = volume;

            source.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            source.start(0);

            AudioEngine._noiseSource = source;
            AudioEngine._noiseGain = gain;
            AudioEngine._playing = true;
            return true;
        } catch (e) {
            console.warn('AudioEngine: impossible de démarrer le bruit blanc :', e.message);
            return false;
        }
    }

    /** Arrête proprement le bruit blanc. */
    static stopWhiteNoise() {
        try {
            if (AudioEngine._noiseSource) {
                AudioEngine._noiseSource.stop();
                AudioEngine._noiseSource.disconnect();
            }
            if (AudioEngine._noiseGain) {
                AudioEngine._noiseGain.disconnect();
            }
        } catch (_) {}
        AudioEngine._noiseSource = null;
        AudioEngine._noiseGain = null;
        AudioEngine._playing = false;
    }

    /** Indique si le bruit blanc est en cours de lecture. */
    static isWhiteNoisePlaying() {
        return AudioEngine._playing;
    }

    /** Bascule lecture/arrêt du bruit blanc et retourne le nouvel état. */
    static toggleWhiteNoise(volume = 0.08) {
        if (AudioEngine._playing) {
            AudioEngine.stopWhiteNoise();
            return false;
        }
        return AudioEngine.startWhiteNoise(volume);
    }

    /** Joue une alarme sonore (3 bips doux) et envoie une notification navigateur si autorisée. */
    static playAlarm(title = 'Rappel Learning OS', body = '') {
        try {
            const ctx = AudioEngine._getContext();
            if (ctx) {
                const playBeep = (freq, startTime, duration) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
                    gain.gain.setValueAtTime(0.28, ctx.currentTime + startTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTime + duration);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(ctx.currentTime + startTime);
                    osc.stop(ctx.currentTime + startTime + duration);
                };
                playBeep(880, 0, 0.25);
                playBeep(880, 0.35, 0.25);
                playBeep(1174.66, 0.7, 0.5);
            }
        } catch (e) {
            console.warn('AudioEngine: erreur alarme :', e.message);
        }

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
                const n = new Notification(title, {
                    body: body || 'Il est temps de passer à l’action.',
                });
                n.onclick = () => {
                    try { window.focus(); } catch (_) {}
                    n.close();
                };
            } catch (_) {}
        }
    }
}
