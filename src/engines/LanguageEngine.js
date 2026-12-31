import { Event } from '../models/Event.js';

export function buildDefaultLanguagePillars(totalMinutes = 45) {
    const dur = Math.max(20, parseInt(totalMinutes, 10) || 45);
    const p1 = Math.max(5, Math.round(dur * 0.22));
    const p2 = Math.max(5, Math.round(dur * 0.22));
    const p3 = Math.max(5, Math.round(dur * 0.22));
    const p4 = Math.max(5, dur - p1 - p2 - p3);
    return {
        vocab: { title: "Vocabulaire et phrases", duration: p1, doneToday: false },
        listening: { title: "Écoute active", duration: p2, doneToday: false },
        pronunciation: { title: "Répétition et prononciation", duration: p3, doneToday: false },
        conversation: { title: "Conversation active", duration: p4, doneToday: false }
    };
}

export function getShortLanguageCode(lang = {}) {
    const rawIcon = String(lang.icon || '').trim();
    if (/^[A-Za-z0-9]{1,4}$/.test(rawIcon)) return rawIcon.toUpperCase();
    const n = String(lang.name || '').trim().toLowerCase();
    const map = {
        anglais: 'EN', english: 'EN',
        français: 'FR', francais: 'FR', french: 'FR',
        espagnol: 'ES', spanish: 'ES',
        allemand: 'DE', german: 'DE',
        italien: 'IT', italian: 'IT',
        chinois: 'ZH', chinese: 'ZH', mandarin: 'ZH',
        japonais: 'JA', japanese: 'JA',
        arabe: 'AR', arabic: 'AR',
        russe: 'RU', russian: 'RU',
        portugais: 'PT', portuguese: 'PT',
        coréen: 'KO', coreen: 'KO', korean: 'KO'
    };
    if (map[n]) return map[n];
    const clean = n.replace(/[^a-z]/g, '');
    return clean ? clean.slice(0, 2).toUpperCase() : 'LG';
}

function toDayUtcSerial(dateInput = new Date()) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    const safe = Number.isNaN(d.getTime()) ? new Date() : d;
    return Math.floor(Date.UTC(safe.getFullYear(), safe.getMonth(), safe.getDate()) / 86400000);
}

function toTimeMinutes(hhmm) {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function fromTimeMinutes(total) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const DEFAULT_PROGRAM_ENGLISH = {
    id: 'lang_english',
    name: 'Anglais',
    icon: '🇬🇧',
    level: 'A1',
    goal: 'Progression vers A2 fonctionnel + conversation orale de 2h le 25 décembre 2026',
    scheduleMode: 'daily',
    plan: {
        sessionsPerWeek: 7,
        duration: 45,
        preferredSlot: 'evening',
        preferredDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    },
    pillars: buildDefaultLanguagePillars(45),
    targetMilestoneDate: '2026-12-25',
    targetMilestoneTitle: 'Conversation orale prolongée de 2 heures',
    tracking: {
        sessionsCompleted: 0,
        minutesStudied: 0,
        vocabularyWords: 0
    },
    resources: [
        { id: 'res_bbc_learning', title: "BBC 6 Minute English (A2)", type: "video", value: "https://www.bbc.co.uk/learningenglish" },
        { id: 'res_elsa_speak', title: "Prononciation & Répétition", type: "app", value: "https://elsaspeak.com" }
    ]
};

export class LanguageEngine {
    constructor(storageProvider) {
        this.storage = storageProvider;
        this.languagesCache = null;
    }

    _normalizeLanguageEntry(lang) {
        if (!lang || typeof lang !== 'object') return lang;
        const isEng = lang.id === 'lang_english' || /anglais|english/i.test(String(lang.name || ''));
        const dur = parseInt(lang.plan?.duration, 10) || (isEng ? 45 : 30);
        const scheduleMode = lang.scheduleMode || (isEng ? 'daily' : 'alternate_2d');
        const pillars = (lang.pillars && typeof lang.pillars === 'object' && Object.keys(lang.pillars).length > 0)
            ? lang.pillars
            : buildDefaultLanguagePillars(dur);
        const plan = {
            sessionsPerWeek: lang.plan?.sessionsPerWeek ?? (scheduleMode === 'daily' ? 7 : 3),
            duration: dur,
            preferredSlot: lang.plan?.preferredSlot || 'evening',
            preferredDays: Array.isArray(lang.plan?.preferredDays) && lang.plan.preferredDays.length > 0
                ? lang.plan.preferredDays
                : (scheduleMode === 'daily'
                    ? ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
                    : ['monday', 'wednesday', 'friday'])
        };
        return {
            ...lang,
            scheduleMode,
            pillars,
            plan,
            targetMilestoneDate: lang.targetMilestoneDate || null,
            targetMilestoneTitle: lang.targetMilestoneTitle || null,
            tracking: {
                sessionsCompleted: lang.tracking?.sessionsCompleted ?? 0,
                minutesStudied: lang.tracking?.minutesStudied ?? 0,
                vocabularyWords: lang.tracking?.vocabularyWords ?? 0
            },
            resources: Array.isArray(lang.resources) ? lang.resources : []
        };
    }

    async getLanguages() {
        let list = await this.storage.loadData('user_languages');
        let dirty = false;
        if (!list || !Array.isArray(list) || list.length === 0) {
            list = [DEFAULT_PROGRAM_ENGLISH];
            dirty = true;
        } else {
            // S'assurer que l'Anglais avec ses 4 piliers est toujours présent
            const englishIndex = list.findIndex(l => l.id === 'lang_english' || /anglais|english/i.test(l.name));
            if (englishIndex === -1) {
                list.push(DEFAULT_PROGRAM_ENGLISH);
                dirty = true;
            }
            list = list.map(item => {
                const hadPillars = Boolean(item && item.pillars);
                const hadMode = Boolean(item && item.scheduleMode);
                const norm = this._normalizeLanguageEntry(item);
                if (!hadPillars || !hadMode) dirty = true;
                return norm;
            });
        }
        if (dirty) {
            await this.storage.saveData('user_languages', list);
        }
        this.languagesCache = list;
        return list;
    }

    getAllLanguagesSync() {
        return this.languagesCache || [DEFAULT_PROGRAM_ENGLISH];
    }

    getDailyLanguagesCue(dateInput = new Date(), sourceList = null) {
        const list = Array.isArray(sourceList) && sourceList.length > 0
            ? sourceList.map(l => this._normalizeLanguageEntry(l))
            : this.getAllLanguagesSync().map(l => this._normalizeLanguageEntry(l));

        const mandatory = list.filter(l => l.scheduleMode === 'daily');
        const alternatingPool = list.filter(l => l.scheduleMode === 'alternate_2d');
        const customPool = list.filter(l => l.scheduleMode === 'custom');

        const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
        const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const todayDayKey = dayNames[safeDate.getDay()];
        const serial = toDayUtcSerial(safeDate);

        let alternatingToday = null;
        let alternatingNext = null;
        let blockDay = null;
        if (alternatingPool.length > 0) {
            const idx = Math.floor(serial / 2) % alternatingPool.length;
            alternatingToday = alternatingPool[idx];
            alternatingNext = alternatingPool.length > 1 ? alternatingPool[(idx + 1) % alternatingPool.length] : null;
            blockDay = (serial % 2) + 1;
        }

        const customToday = customPool.filter(l => (l.plan?.preferredDays || []).includes(todayDayKey));

        const items = [
            ...mandatory.map(lang => ({
                lang,
                role: 'mandatory',
                badge: 'Obligatoire chaque jour'
            })),
            ...(alternatingToday ? [{
                lang: alternatingToday,
                role: 'alternate_2d',
                badge: `Cycle 2 jours · Jour ${blockDay}/2`
            }] : []),
            ...customToday.map(lang => ({
                lang,
                role: 'custom',
                badge: 'Séance prévue ce jour'
            }))
        ];

        return {
            date: safeDate.toLocaleDateString('fr-CA'),
            mandatory,
            alternatingToday,
            alternatingNext,
            alternatingPool,
            blockDay,
            items
        };
    }

    getDailyCueSync(dateInput = new Date()) {
        return this.getDailyLanguagesCue(dateInput, this.getAllLanguagesSync());
    }

    async saveLanguage(langData) {
        let languages = await this.getLanguages();
        const id = langData.id || `lang_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        
        // Auto-détection du drapeau
        const flags = {
            'anglais': '🇬🇧', 'english': '🇬🇧',
            'français': '🇫🇷', 'french': '🇫🇷',
            'espagnol': '🇪🇸', 'spanish': '🇪🇸',
            'allemand': '🇩🇪', 'german': '🇩🇪',
            'italien': '🇮🇹', 'italian': '🇮🇹',
            'chinois': '🇨🇳', 'chinese': '🇨🇳',
            'japonais': '🇯🇵', 'japanese': '🇯🇵',
            'arabe': '🇸🇦', 'arabic': '🇸🇦',
            'russe': '🇷🇺', 'russian': '🇷🇺',
            'portugais': '🇵🇹', 'portuguese': '🇵🇹'
        };
        const cleanName = (langData.name || '').trim().toLowerCase();
        const defaultIcon = flags[cleanName] || '🌐';

        const existingIndex = languages.findIndex(l => l.id === id);
        const existing = existingIndex >= 0 ? languages[existingIndex] : null;
        const isEng = id === 'lang_english' || /anglais|english/i.test(cleanName);
        const defaultMode = isEng
            ? 'daily'
            : (Array.isArray(langData.plan?.preferredDays) ? 'custom' : 'alternate_2d');
        const scheduleMode = langData.scheduleMode || existing?.scheduleMode || defaultMode;
        const dur = langData.plan?.duration ?? existing?.plan?.duration ?? (isEng ? 45 : 30);

        const lang = {
            id,
            name: langData.name || existing?.name || 'Nouvelle Langue',
            icon: langData.icon || existing?.icon || defaultIcon,
            level: langData.level !== undefined ? langData.level : (existing?.level || 'A1'),
            goal: langData.goal !== undefined ? langData.goal : (existing?.goal || ''),
            scheduleMode,
            resources: Array.isArray(langData.resources) ? langData.resources : (existing?.resources || []),
            pillars: langData.pillars || existing?.pillars || buildDefaultLanguagePillars(dur),
            targetMilestoneDate: langData.targetMilestoneDate !== undefined
                ? (langData.targetMilestoneDate || null)
                : (existing?.targetMilestoneDate || null),
            targetMilestoneTitle: langData.targetMilestoneTitle !== undefined
                ? (langData.targetMilestoneTitle || null)
                : (existing?.targetMilestoneTitle || 'Pratique fluide et compréhension autonome'),
            plan: {
                sessionsPerWeek: langData.plan?.sessionsPerWeek ?? existing?.plan?.sessionsPerWeek ?? (scheduleMode === 'daily' ? 7 : 3),
                duration: dur,
                preferredSlot: langData.plan?.preferredSlot || existing?.plan?.preferredSlot || 'evening',
                preferredDays: Array.isArray(langData.plan?.preferredDays) 
                    ? langData.plan.preferredDays 
                    : (existing?.plan?.preferredDays || (scheduleMode === 'daily'
                        ? ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
                        : ['monday', 'wednesday', 'friday']))
            },
            tracking: {
                sessionsCompleted: langData.tracking?.sessionsCompleted ?? existing?.tracking?.sessionsCompleted ?? 0,
                minutesStudied: langData.tracking?.minutesStudied ?? existing?.tracking?.minutesStudied ?? 0,
                vocabularyWords: langData.tracking?.vocabularyWords ?? existing?.tracking?.vocabularyWords ?? 0
            }
        };

        if (existingIndex >= 0) {
            languages[existingIndex] = lang;
        } else {
            languages.push(lang);
        }

        await this.storage.saveData('user_languages', languages);
        this.languagesCache = languages;
        return lang;
    }

    async deleteLanguage(id) {
        let languages = await this.getLanguages();
        languages = languages.filter(l => l.id !== id);
        await this.storage.saveData('user_languages', languages);
        this.languagesCache = languages;
        return true;
    }

    async getLanguage(id) {
        const languages = await this.getLanguages();
        return languages.find(l => l.id === id) || null;
    }

    async toggleDailyPillar(langId, pillarKey, isDone) {
        const lang = await this.getLanguage(langId);
        if (!lang) return null;
        if (!lang.pillars) {
            lang.pillars = {
                vocab: { title: "Vocabulaire et phrases", duration: 10, doneToday: false },
                listening: { title: "Écoute active", duration: 10, doneToday: false },
                pronunciation: { title: "Répétition et prononciation", duration: 10, doneToday: false },
                conversation: { title: "Conversation active", duration: 15, doneToday: false }
            };
        }
        if (lang.pillars[pillarKey]) {
            lang.pillars[pillarKey].doneToday = Boolean(isDone);
            if (isDone) {
                lang.tracking = lang.tracking || { sessionsCompleted: 0, minutesStudied: 0, vocabularyWords: 0 };
                lang.tracking.minutesStudied += lang.pillars[pillarKey].duration || 10;
            }
            await this.saveLanguage(lang);
        }
        return lang;
    }

    async addResource(langId, resource) {
        const lang = await this.getLanguage(langId);
        if (!lang) return null;
        const resId = resource.id || `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newResource = {
            id: resId,
            title: resource.title || 'Ressource',
            type: resource.type || 'link', // 'link' | 'book' | 'app' | 'video'
            value: resource.value || resource.url || ''
        };
        lang.resources = lang.resources || [];
        lang.resources.push(newResource);
        await this.saveLanguage(lang);
        return newResource;
    }

    async updateResource(langId, resourceId, updated) {
        const lang = await this.getLanguage(langId);
        if (!lang) return null;
        const index = (lang.resources || []).findIndex(r => r.id === resourceId);
        if (index === -1) return null;
        lang.resources[index] = {
            ...lang.resources[index],
            ...updated,
            id: resourceId
        };
        await this.saveLanguage(lang);
        return lang.resources[index];
    }

    async deleteResource(langId, resourceId) {
        const lang = await this.getLanguage(langId);
        if (!lang) return false;
        lang.resources = (lang.resources || []).filter(r => r.id !== resourceId);
        await this.saveLanguage(lang);
        return true;
    }

    async updateTracking(langId, { sessionsDelta = 0, minutesDelta = 0, vocabDelta = 0, sessions = null, minutes = null, vocab = null } = {}) {
        const lang = await this.getLanguage(langId);
        if (!lang) return null;
        lang.tracking = lang.tracking || { sessionsCompleted: 0, minutesStudied: 0, vocabularyWords: 0 };
        
        if (sessions !== null) lang.tracking.sessionsCompleted = Math.max(0, sessions);
        else lang.tracking.sessionsCompleted = Math.max(0, lang.tracking.sessionsCompleted + sessionsDelta);

        if (minutes !== null) lang.tracking.minutesStudied = Math.max(0, minutes);
        else lang.tracking.minutesStudied = Math.max(0, lang.tracking.minutesStudied + minutesDelta);

        if (vocab !== null) lang.tracking.vocabularyWords = Math.max(0, vocab);
        else lang.tracking.vocabularyWords = Math.max(0, lang.tracking.vocabularyWords + vocabDelta);

        await this.saveLanguage(lang);
        return lang.tracking;
    }

    async resetTracking(langId) {
        const lang = await this.getLanguage(langId);
        if (!lang) return null;
        lang.tracking = { sessionsCompleted: 0, minutesStudied: 0, vocabularyWords: 0 };
        await this.saveLanguage(lang);
        return lang.tracking;
    }

    _pickFreeSlotForDate(dateStr, duration, preferredSlot, dayEvents) {
        const slotCandidates = {
            morning_early: ['04:00', '04:30', '05:00', '05:30', '06:00', '06:30', '07:00', '07:30'],
            morning: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '07:00'],
            evening: ['20:00', '19:30', '20:30', '21:00', '19:00', '18:30', '18:00', '21:30', '17:30'],
            auto: ['20:00', '07:30', '18:00', '19:00', '17:00', '20:30', '08:30', '16:00']
        };
        const ordered = slotCandidates[preferredSlot] || slotCandidates.evening;
        const fallback = ['07:00', '08:00', '12:30', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '21:30'];
        const allCandidates = [...new Set([...ordered, ...fallback])];

        const occupied = dayEvents
            .filter(e => e && e.date === dateStr && e.startTime)
            .map(e => {
                const s = toTimeMinutes(e.startTime);
                const end = e.endTime ? toTimeMinutes(e.endTime) : s + (parseInt(e.duration || e.targetDuration, 10) || 30);
                return [s, Math.max(s + 15, end)];
            });

        for (const cand of allCandidates) {
            const s = toTimeMinutes(cand);
            const end = s + duration;
            if (end > 23 * 60 + 30) continue;
            const overlaps = occupied.some(([os, oe]) => s < oe && end > os);
            if (!overlaps) {
                return { startTime: cand, endTime: fromTimeMinutes(end) };
            }
        }
        return { startTime: '20:00', endTime: fromTimeMinutes(20 * 60 + duration) };
    }

    /**
     * Crée des séances dans le planning à partir du plan d'apprentissage sur 4 semaines (sans chevauchement).
     */
    async generatePlanningSessions(langId, planningEngine, baseDate = new Date()) {
        const allLanguages = await this.getLanguages();
        const lang = allLanguages.find(l => l.id === langId);
        if (!lang || !planningEngine) return { success: false, reason: 'Langue ou Planning introuvable' };

        const plan = lang.plan || { sessionsPerWeek: 3, duration: 30, preferredDays: ['monday', 'wednesday', 'friday'] };
        const duration = parseInt(plan.duration, 10) || 30;
        const preferredDays = plan.preferredDays && plan.preferredDays.length > 0
            ? plan.preferredDays
            : ['monday', 'wednesday', 'friday'];

        const dayMap = {
            'sunday': 0, 'dimanche': 0,
            'monday': 1, 'lundi': 1,
            'tuesday': 2, 'mardi': 2,
            'wednesday': 3, 'mercredi': 3,
            'thursday': 4, 'jeudi': 4,
            'friday': 5, 'vendredi': 5,
            'saturday': 6, 'samedi': 6
        };
        const targetDayNums = preferredDays.map(d => dayMap[d.toLowerCase()]).filter(n => n !== undefined);

        const existingEvents = typeof planningEngine.getEvents === 'function'
            ? await planningEngine.getEvents()
            : [];
        const otherEvents = existingEvents.filter(e => !(e && e.source === 'language_plan' && String(e.id || '').startsWith(`ev_lang_${lang.id}_`)));

        let createdCount = 0;
        const start = new Date(baseDate);
        // Génération sur 28 jours (4 semaines)
        for (let i = 0; i < 28; i++) {
            const cur = new Date(start);
            cur.setDate(start.getDate() + i);
            const dayNum = cur.getDay();
            const dateStr = cur.toLocaleDateString('fr-CA');

            let shouldSchedule = false;
            if (lang.scheduleMode === 'daily') {
                shouldSchedule = true;
            } else if (lang.scheduleMode === 'alternate_2d') {
                const cue = this.getDailyLanguagesCue(cur, allLanguages);
                shouldSchedule = Boolean(cue.alternatingToday && cue.alternatingToday.id === lang.id);
            } else {
                shouldSchedule = targetDayNums.includes(dayNum);
            }

            if (shouldSchedule) {
                const { startTime, endTime } = this._pickFreeSlotForDate(dateStr, duration, plan.preferredSlot || 'evening', otherEvents);

                const ev = new Event({
                    id: `ev_lang_${lang.id}_${dateStr}`,
                    title: `Pratique ${lang.name} (${lang.level})`,
                    date: dateStr,
                    startTime,
                    endTime,
                    type: 'revision',
                    impact: 'bloc',
                    mandatory: lang.scheduleMode === 'daily',
                    lockStatus: 'flexible',
                    priority: lang.scheduleMode === 'daily' ? 'high' : 'medium',
                    source: 'language_plan',
                    notes: `Séance planifiée (${lang.scheduleMode === 'alternate_2d' ? 'Cycle 2 jours' : (lang.scheduleMode === 'daily' ? 'Quotidienne' : 'Personnalisée')}) : ${lang.goal || 'Pratique régulière'}`
                });

                if (typeof planningEngine.saveEvent === 'function') {
                    await planningEngine.saveEvent(ev);
                    otherEvents.push(ev);
                    createdCount++;
                }
            }
        }

        return { success: true, count: createdCount };
    }
}
