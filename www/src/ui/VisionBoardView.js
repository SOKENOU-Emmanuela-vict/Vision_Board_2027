import { escapeHtml } from '../utils/html.js';
import { isSafeRasterImageUrl } from '../utils/security.js';

export { isSafeRasterImageUrl };

const DOMAINS = [
    { key: 'Corps', color: '#8b3a4f' },
    { key: 'Esprit', color: '#6b1d35' },
    { key: 'Amour', color: '#a84f65' },
    { key: 'Travail', color: '#4a1525' },
    { key: 'Argent', color: '#7d4454' },
    { key: 'Joie', color: '#b86b7d' }
];

const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const STORAGE_KEY = 'vision_board_2027';

export class VisionBoardView {
    constructor(containerId, app) {
        this.container = typeof containerId === 'string' && typeof document !== 'undefined'
            ? document.getElementById(containerId)
            : (containerId || (typeof document !== 'undefined' ? document.getElementById('app-root') : null));
        this.app = app;
        this.selectedDomain = 'Tout';
        this.selectedWeek = null;
        this.darkMode = false;
    }

    async _loadData() {
        const emptyWeeks = () => Array.from({ length: 52 }, () => Array(7).fill(false));
        const emptyByDomain = () => Object.fromEntries(DOMAINS.map(d => [d.key, emptyWeeks()]));
        const defaults = {
            wordOfYear: '',
            affirmation: '',
            photos: [],
            goals: [],
            weeks52: emptyWeeks(),
            weeksByDomain: emptyByDomain()
        };
        try {
            const raw = this.app?.storage && typeof this.app.storage.loadData === 'function'
                ? await this.app.storage.loadData(STORAGE_KEY)
                : null;
            if (!raw || typeof raw !== 'object') return defaults;
            const normWeeks = (arr) => {
                const src = Array.isArray(arr) && arr.length === 52 ? arr : emptyWeeks();
                return src.map(w => (Array.isArray(w) && w.length === 7 ? w.map(Boolean) : Array(7).fill(Boolean(w))));
            };
            const weeksByDomain = emptyByDomain();
            if (raw.weeksByDomain && typeof raw.weeksByDomain === 'object') {
                for (const d of DOMAINS) {
                    weeksByDomain[d.key] = normWeeks(raw.weeksByDomain[d.key]);
                }
            }
            return {
                wordOfYear: typeof raw.wordOfYear === 'string' ? raw.wordOfYear : '',
                affirmation: typeof raw.affirmation === 'string' ? raw.affirmation : '',
                photos: Array.isArray(raw.photos)
                    ? raw.photos
                        .filter(p => p && typeof p === 'object' && !Array.isArray(p))
                        .map(p => ({
                            title: typeof p.title === 'string' ? p.title : 'Inspiration 2027',
                            domain: typeof p.domain === 'string' ? p.domain : 'Joie',
                            img: isSafeRasterImageUrl(p.img) ? p.img.trim() : ''
                        }))
                    : [],
                goals: Array.isArray(raw.goals)
                    ? raw.goals.filter(g => g && typeof g === 'object' && !Array.isArray(g))
                    : [],
                weeks52: normWeeks(raw.weeks52),
                weeksByDomain
            };
        } catch {
            return defaults;
        }
    }

    async _saveData(data) {
        if (this.app?.storage && typeof this.app.storage.saveData === 'function') {
            await this.app.storage.saveData(STORAGE_KEY, data);
        }
    }

    _domainDaysCount(data, domainKey) {
        const weeks = (data.weeksByDomain && data.weeksByDomain[domainKey]) || [];
        return weeks.reduce((acc, w) => acc + (Array.isArray(w) ? w.filter(Boolean).length : 0), 0);
    }

    _getAggregatedWeeks(data) {
        return Array.from({ length: 52 }, (_, wi) =>
            Array.from({ length: 7 }, (_, di) =>
                Boolean(data.weeks52?.[wi]?.[di]) ||
                DOMAINS.some(d => Boolean(data.weeksByDomain?.[d.key]?.[wi]?.[di]))
            )
        );
    }

    _domainProgress(data, domainKey) {
        const goals = data.goals.filter(g => g.domain === domainKey);
        const daysDone = this._domainDaysCount(data, domainKey);
        const hasGoals = goals.length > 0;
        const allGoalsDone = hasGoals && goals.every(g => g.done);
        const goalRatio = hasGoals ? goals.filter(g => g.done).length / goals.length : 0;
        const dayRatio = Math.min(1, daysDone / 364);
        if (hasGoals) {
            if (allGoalsDone && daysDone >= 364) return 100;
            return Math.min(99, Math.round((goalRatio * 0.7 + dayRatio * 0.3) * 100));
        }
        if (daysDone >= 364) return 100;
        if (daysDone > 0) return Math.min(99, Math.max(1, Math.round(dayRatio * 100)));
        return 0;
    }

    _arcPath(cx, cy, r, a0, a1) {
        const x0 = cx + r * Math.cos(a0);
        const y0 = cy + r * Math.sin(a0);
        const x1 = cx + r * Math.cos(a1);
        const y1 = cy + r * Math.sin(a1);
        return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    }

    _buildWheelSvg(data) {
        const cx = 150, cy = 150, rOuter = 118, rInner = 46, rArcOuter = 134, rArcInner = 54;
        const step = (Math.PI * 2) / DOMAINS.length;
        const trackBorder = this.darkMode ? '#3d2c4f' : '#e5d8d0';
        const centerBg = this.darkMode ? '#251931' : '#ffffff';
        const centerTitle = this.darkMode ? '#f5effa' : '#2a181e';
        const centerSub = this.darkMode ? '#b794f4' : '#6b1d35';

        const slices = DOMAINS.map((d, i) => {
            const a0 = i * step - Math.PI / 2;
            const a1 = a0 + step;
            const pct = this._domainProgress(data, d.key);
            const active = this.selectedDomain === d.key;
            const opacity = this.selectedDomain === 'Tout' || active ? '1' : '0.45';

            // Wedge background
            const x0 = cx + rOuter * Math.cos(a0), y0 = cy + rOuter * Math.sin(a0);
            const x1 = cx + rOuter * Math.cos(a1), y1 = cy + rOuter * Math.sin(a1);
            const ix0 = cx + rInner * Math.cos(a1), iy0 = cy + rInner * Math.sin(a1);
            const ix1 = cx + rInner * Math.cos(a0), iy1 = cy + rInner * Math.sin(a0);
            const wedgePath = `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L ${ix0.toFixed(1)} ${iy0.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${ix1.toFixed(1)} ${iy1.toFixed(1)} Z`;

            // Outer & inner progress arcs that grow until all 6 touch and close the circle
            const gap = 0.015;
            const trackOuter = this._arcPath(cx, cy, rArcOuter, a0 + gap, a1 - gap);
            const trackInner = this._arcPath(cx, cy, rArcInner, a0 + gap, a1 - gap);
            const progEnd = a0 + gap + ((a1 - a0 - gap * 2) * (pct / 100));
            const progOuter = pct > 0 ? this._arcPath(cx, cy, rArcOuter, a0 + gap, progEnd) : '';
            const progInner = pct > 0 ? this._arcPath(cx, cy, rArcInner, a0 + gap, progEnd) : '';

            const mid = a0 + step / 2;
            const tx = cx + ((rOuter + rInner) / 2) * Math.cos(mid);
            const ty = cy + ((rOuter + rInner) / 2) * Math.sin(mid);

            return `
                <g class="vb-wheel-slice" data-domain="${d.key}" style="cursor:pointer; opacity:${opacity}; transition:opacity 0.2s;">
                    <path d="${wedgePath}" fill="${d.color}" fill-opacity="${0.22 + (pct / 100) * 0.78}" stroke="${this.darkMode ? '#1b1224' : '#faf6f2'}" stroke-width="${active ? '4' : '2'}"></path>
                    <path d="${trackOuter}" fill="none" stroke="${trackBorder}" stroke-width="6" stroke-linecap="round"></path>
                    ${progOuter ? `<path d="${progOuter}" fill="none" stroke="${d.color}" stroke-width="6" stroke-linecap="round"></path>` : ''}
                    <path d="${trackInner}" fill="none" stroke="${trackBorder}" stroke-width="4" stroke-linecap="round"></path>
                    ${progInner ? `<path d="${progInner}" fill="none" stroke="${d.color}" stroke-width="4" stroke-linecap="round"></path>` : ''}
                    <text x="${tx.toFixed(1)}" y="${(ty - 6).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${pct >= 50 ? '#ffffff' : centerTitle}" font-size="11" font-weight="700">${d.key}</text>
                    <text x="${tx.toFixed(1)}" y="${(ty + 9).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${pct >= 50 ? '#f2e4e8' : centerSub}" font-size="10" font-weight="600">${pct}%</text>
                </g>
            `;
        }).join('');

        const centerText = data.wordOfYear ? data.wordOfYear.slice(0, 12) : '2027';
        return `
            <svg viewBox="0 0 300 300" style="width:280px; max-width:100%; height:auto; display:block; margin:0 auto;">
                ${slices}
                <circle cx="${cx}" cy="${cy}" r="${rInner - 4}" fill="${centerBg}" stroke="${trackBorder}" stroke-width="2" class="vb-wheel-center" style="cursor:pointer;"></circle>
                <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="${centerSub}" font-size="9" font-weight="700">MON ANNÉE</text>
                <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="${centerTitle}" font-size="12" font-weight="700">${escapeHtml(centerText)}</text>
            </svg>
        `;
    }

    async render() {
        if (!this.container) return;
        const data = await this._loadData();
        const filteredPhotos = data.photos.filter(p => this.selectedDomain === 'Tout' || p.domain === this.selectedDomain);
        const filteredGoals = data.goals.filter(g => this.selectedDomain === 'Tout' || g.domain === this.selectedDomain);
        const activeWeeks = this.selectedDomain === 'Tout'
            ? this._getAggregatedWeeks(data)
            : (data.weeksByDomain[this.selectedDomain] || this._getAggregatedWeeks(data));
        const totalDaysDone = activeWeeks.reduce((acc, w) => acc + w.filter(Boolean).length, 0);
        const completeWeeks = activeWeeks.filter(w => w.every(Boolean)).length;
        const completeDomains = DOMAINS.filter(d => this._domainProgress(data, d.key) === 100);
        const incompleteDomains = DOMAINS.filter(d => this._domainProgress(data, d.key) < 100);

        const bgPage = this.darkMode ? '#1b1224' : '#faf6f2';
        const bgCard = this.darkMode ? '#251931' : '#ffffff';
        const bgAlt = this.darkMode ? '#2f203d' : '#f3ece6';
        const textMain = this.darkMode ? '#f5effa' : '#2a181e';
        const textMuted = this.darkMode ? '#b5a3c4' : '#6e545c';
        const border = this.darkMode ? '#3d2c4f' : '#e5d8d0';
        const accent = this.darkMode ? '#b794f4' : '#6b1d35';
        const accentText = this.darkMode ? '#1b1224' : '#ffffff';

        this.container.innerHTML = `
<div class="bureau" data-univers="bureau" style="background:${bgPage}; color:${textMain};">
    <aside class="bureau-sidebar" style="background:${bgAlt}; border-right:1px solid ${border};">
        <div class="bureau-brand">
            <div class="bureau-brand-icon" style="background:${accent}; color:${accentText};"><i class="bi bi-stars"></i></div>
            <span>Vision Board 2027</span>
        </div>
        <nav class="bureau-nav">
            <div class="bureau-nav-item" data-view="desktop"><i class="bi bi-house-door"></i> Bureau</div>
            <div class="bureau-nav-item active" data-view="vision"><i class="bi bi-stars"></i> Vision Board</div>
            <div class="bureau-nav-item" data-view="planning"><i class="bi bi-calendar3"></i> Planning</div>
            <div class="bureau-nav-item" data-view="academic"><i class="bi bi-mortarboard"></i> École</div>
            <div class="bureau-nav-item" data-view="languages"><i class="bi bi-globe"></i> Langues</div>
            <div class="bureau-nav-item" data-view="life"><i class="bi bi-heart"></i> Vie</div>
        </nav>
        <button type="button" id="vb-toggle-theme" class="btn btn-outline btn-sm" style="margin-top:auto; width:100%;">
            ${this.darkMode ? 'Mode clair (crème)' : 'Mode sombre (prune)'}
        </button>
    </aside>

    <main class="bureau-content" style="background:${bgPage}; color:${textMain}; padding:24px; overflow-y:auto;">
        <header style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
            <div>
                <h1 style="font-family:Georgia, serif; margin:0; font-size:1.65rem; color:${textMain};">Vision Board 2027</h1>
                <p style="margin:4px 0 0; color:${textMuted}; font-size:0.9rem;">Ton espace pour visualiser et suivre ton année 2027.</p>
            </div>
            <button type="button" id="vb-edit-word" class="btn btn-sm" style="background:${accent}; color:${accentText}; border:none; border-radius:8px; padding:8px 14px; cursor:pointer; font-weight:600;">
                Définir mon mot & affirmation
            </button>
        </header>

        <!-- ROUE 2027 + ARCS DE PROGRESSION + AFFIRMATION -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:16px; margin-bottom:20px;">
            <div style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px; text-align:center;">
                ${this._buildWheelSvg(data)}
                <div style="font-size:0.82rem; color:${textMuted}; margin-top:6px;">
                    <strong>${completeDomains.length} / 6</strong> domaines complets
                    ${completeDomains.length === 6
                        ? ' — Cercle fermé !'
                        : ` · Reste : ${incompleteDomains.map(d => d.key).join(', ')}`}
                </div>
                <button type="button" id="vb-reset-filter" style="margin-top:8px; background:transparent; border:1px solid ${border}; color:${textMuted}; border-radius:999px; padding:4px 12px; font-size:0.8rem; cursor:pointer;">
                    Filtre actif : ${escapeHtml(this.selectedDomain)} ${this.selectedDomain !== 'Tout' ? '(Tout afficher)' : ''}
                </button>
            </div>
            <div style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:22px; display:flex; flex-direction:column; justify-content:center; gap:14px;">
                <div>
                    <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.6px; color:${accent}; font-weight:700;">Mot de l’année 2027</div>
                    <div style="font-family:Georgia, serif; font-size:1.5rem; margin-top:4px; color:${textMain};">${escapeHtml(data.wordOfYear || 'À définir')}</div>
                </div>
                <div style="border-top:1px solid ${border}; padding-top:14px;">
                    <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.6px; color:${accent}; font-weight:700;">Affirmation du jour</div>
                    <p style="font-family:Georgia, serif; font-style:italic; font-size:1.05rem; margin:6px 0 0; color:${textMain};">
                        ${data.affirmation ? `« ${escapeHtml(data.affirmation)} »` : 'Ajoute ton affirmation pour guider ton année.'}
                    </p>
                </div>
            </div>
        </div>

        <!-- GRILLE DE PHOTOS -->
        <section style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px; margin-bottom:20px;">
            <h2 style="font-family:Georgia, serif; margin:0 0 12px; font-size:1.2rem; color:${textMain};">Mes photos d’inspiration (${filteredPhotos.length})</h2>
            <form id="vb-form-photo" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
                <input type="text" id="vb-photo-title" class="form-input" placeholder="Titre de l’image (optionnel)..." style="flex:2; min-width:150px;">
                <select id="vb-photo-domain" class="form-input" style="flex:1; min-width:120px;">
                    ${DOMAINS.map(d => `<option value="${d.key}">${d.key}</option>`).join('')}
                </select>
                <input type="file" id="vb-photo-file" accept="image/*" class="form-input" style="flex:2; min-width:170px;">
                <button type="submit" style="background:${accent}; color:${accentText}; border:none; border-radius:8px; padding:8px 16px; cursor:pointer; font-weight:600;">Ajouter</button>
            </form>
            ${filteredPhotos.length === 0
                ? `<p style="color:${textMuted}; font-size:0.9rem; margin:8px 0;">Aucune photo ici pour le moment. Ajoute ta première inspiration.</p>`
                : `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:12px;">
                    ${filteredPhotos.map((p) => {
                        const idx = data.photos.indexOf(p);
                        return `
                        <div style="border:1px solid ${border}; border-radius:10px; overflow:hidden; background:${bgAlt};">
                            ${p.img && isSafeRasterImageUrl(p.img) ? `<img src="${escapeHtml(p.img)}" alt="${escapeHtml(p.title)}" style="width:100%; height:150px; object-fit:cover; display:block;">` : ''}
                            <div style="padding:10px; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                <div style="min-width:0;">
                                    <div style="font-weight:600; font-size:0.88rem; color:${textMain}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.title)}</div>
                                    <div style="font-size:0.75rem; color:${accent};">${escapeHtml(p.domain)}</div>
                                </div>
                                <button type="button" class="vb-del-photo" data-idx="${idx}" style="border:none; background:transparent; color:${textMuted}; cursor:pointer; font-size:1rem;" title="Supprimer">✕</button>
                            </div>
                        </div>`;
                    }).join('')}
                   </div>`}
        </section>

        <!-- OBJECTIFS 2027 -->
        <section style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px; margin-bottom:20px;">
            <h2 style="font-family:Georgia, serif; margin:0 0 12px; font-size:1.2rem; color:${textMain};">Mes objectifs 2027 (${filteredGoals.length})</h2>
            <form id="vb-form-goal" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
                <input type="text" id="vb-goal-title" class="form-input" placeholder="Nouvel objectif..." required style="flex:2; min-width:160px;">
                <select id="vb-goal-domain" class="form-input" style="flex:1; min-width:120px;">
                    ${DOMAINS.map(d => `<option value="${d.key}">${d.key}</option>`).join('')}
                </select>
                <input type="date" id="vb-goal-date" class="form-input" style="flex:1; min-width:130px;">
                <button type="submit" style="background:${accent}; color:${accentText}; border:none; border-radius:8px; padding:8px 16px; cursor:pointer; font-weight:600;">Ajouter</button>
            </form>
            ${filteredGoals.length === 0
                ? `<p style="color:${textMuted}; font-size:0.9rem; margin:8px 0;">Aucun objectif dans cette catégorie.</p>`
                : `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:12px;">
                    ${filteredGoals.map((g) => {
                        const idx = data.goals.indexOf(g);
                        return `
                        <div style="border:1px solid ${border}; border-radius:10px; padding:12px; background:${bgAlt};">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <span style="font-size:0.75rem; font-weight:700; color:${accent};">${escapeHtml(g.domain)}</span>
                                <button type="button" class="vb-del-goal" data-idx="${idx}" style="border:none; background:transparent; color:${textMuted}; cursor:pointer;">✕</button>
                            </div>
                            <div style="font-weight:600; margin:6px 0 4px; color:${textMain};">${escapeHtml(g.title)}</div>
                            <div style="font-size:0.78rem; color:${textMuted};">${g.date ? `Échéance : ${escapeHtml(g.date)}` : 'Sans échéance'}</div>
                            <button type="button" class="vb-toggle-goal" data-idx="${idx}" style="margin-top:10px; border:1px solid ${border}; background:${g.done ? accent : bgCard}; color:${g.done ? accentText : textMain}; border-radius:8px; padding:5px 10px; font-size:0.8rem; cursor:pointer;">
                                ${g.done ? '✓ Atteint' : 'Marquer atteint'}
                            </button>
                        </div>`;
                    }).join('')}
                   </div>`}
        </section>

        <!-- HEATMAP 52 SEMAINES AVEC JOURS -->
        <section style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                <h2 style="font-family:Georgia, serif; margin:0; font-size:1.2rem; color:${textMain};">Suivi sur 52 semaines${this.selectedDomain !== 'Tout' ? ` — ${escapeHtml(this.selectedDomain)}` : ' — Vue agrégée'}</h2>
                <span style="font-size:0.85rem; color:${accent}; font-weight:700;">${completeWeeks}/52 semaines complètes · ${totalDaysDone}/364 jours de suivi</span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(13, 1fr); gap:5px;">
                ${activeWeeks.map((days, i) => {
                    const count = days.filter(Boolean).length;
                    const ratio = count / 7;
                    const isSel = this.selectedWeek === i;
                    return `<div class="vb-week-cell" data-week="${i}" title="Semaine ${i + 1} (${count}/7 jours)" style="aspect-ratio:1; border-radius:5px; cursor:pointer; background:${count > 0 ? accent : bgAlt}; opacity:${count > 0 ? (0.3 + ratio * 0.7).toFixed(2) : '1'}; border:${isSel ? `2px solid ${textMain}` : `1px solid ${border}`};"></div>`;
                }).join('')}
            </div>
            ${this.selectedWeek !== null ? `
                <div style="margin-top:14px; padding:12px; border-radius:10px; background:${bgAlt}; border:1px solid ${border};">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <strong style="font-size:0.9rem;">Semaine ${this.selectedWeek + 1} (${escapeHtml(this.selectedDomain)}) — ${activeWeeks[this.selectedWeek].filter(Boolean).length}/7 jours</strong>
                        <button type="button" id="vb-close-week" style="border:none; background:transparent; color:${textMuted}; cursor:pointer;">✕</button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(7, 1fr); gap:6px;">
                        ${DAY_LABELS.map((lbl, di) => {
                            const checked = activeWeeks[this.selectedWeek][di];
                            const disabled = this.selectedDomain === 'Tout';
                            return `<button type="button" class="vb-day-btn" data-day="${di}" ${disabled ? 'disabled title="Sélectionne un domaine dans la roue pour cocher ce jour."' : ''} style="padding:8px 4px; border-radius:8px; cursor:${disabled ? 'not-allowed' : 'pointer'}; opacity:${disabled ? '0.75' : '1'}; font-size:0.8rem; font-weight:600; border:1px solid ${checked ? accent : border}; background:${checked ? accent : bgCard}; color:${checked ? accentText : textMain};">${lbl}</button>`;
                        }).join('')}
                    </div>
                    ${this.selectedDomain === 'Tout' ? `<p style="margin:8px 0 0; font-size:0.78rem; color:${textMuted};">Vue agrégée des 6 domaines (lecture seule). Clique sur un domaine dans la roue pour cocher tes jours.</p>` : ''}
                </div>
            ` : ''}
        </section>
    </main>
</div>`;

        // Navigation sidebar
        this.container.querySelectorAll('.bureau-nav-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const viewName = e.currentTarget.getAttribute('data-view');
                if (viewName && this.app.renderView) this.app.renderView(viewName);
            });
        });

        // Theme toggle
        this.container.querySelector('#vb-toggle-theme')?.addEventListener('click', () => {
            this.darkMode = !this.darkMode;
            this.render();
        });

        // Wheel slice click
        this.container.querySelectorAll('.vb-wheel-slice').forEach(el => {
            el.addEventListener('click', () => {
                const d = el.getAttribute('data-domain');
                this.selectedDomain = this.selectedDomain === d ? 'Tout' : d;
                this.render();
            });
        });
        this.container.querySelector('.vb-wheel-center')?.addEventListener('click', () => {
            this.selectedDomain = 'Tout';
            this.render();
        });
        this.container.querySelector('#vb-reset-filter')?.addEventListener('click', () => {
            this.selectedDomain = 'Tout';
            this.render();
        });

        // Word of year & Affirmation
        this.container.querySelector('#vb-edit-word')?.addEventListener('click', async () => {
            const w = prompt("Ton mot de l’année 2027 :", data.wordOfYear || '');
            const a = prompt("Ton affirmation du jour :", data.affirmation || '');
            if (w !== null) data.wordOfYear = w.trim();
            if (a !== null) data.affirmation = a.trim();
            await this._saveData(data);
            this.render();
        });

        // Add photo
        this.container.querySelector('#vb-form-photo')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const file = this.container.querySelector('#vb-photo-file')?.files?.[0];
            let title = (this.container.querySelector('#vb-photo-title')?.value || '').trim();
            if (!title && file && file.name) {
                title = file.name.replace(/\.[^.]+$/, '');
            }
            const domain = this.container.querySelector('#vb-photo-domain')?.value || 'Joie';
            let img = '';
            if (file) {
                const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];
                if (!allowedTypes.includes(String(file.type || '').toLowerCase())) {
                    alert("Format d'image non autorisé. Utilise JPEG, PNG, WebP, GIF ou BMP.");
                    return;
                }
                const rawUrl = await new Promise((resolve) => {
                    const r = new FileReader();
                    r.onload = () => resolve(r.result || '');
                    r.onerror = () => resolve('');
                    r.readAsDataURL(file);
                });
                if (!isSafeRasterImageUrl(rawUrl)) {
                    alert("Image invalide ou format non autorisé.");
                    return;
                }
                img = rawUrl.trim();
            }
            if (title || img) {
                data.photos.push({ title: title || 'Inspiration 2027', domain, img });
                await this._saveData(data);
                this.render();
            }
        });
        this.container.querySelectorAll('.vb-del-photo').forEach(btn => {
            btn.addEventListener('click', async () => {
                data.photos.splice(Number(btn.getAttribute('data-idx')), 1);
                await this._saveData(data);
                this.render();
            });
        });

        // Add / toggle / delete goals
        this.container.querySelector('#vb-form-goal')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const title = (this.container.querySelector('#vb-goal-title')?.value || '').trim();
            const domain = this.container.querySelector('#vb-goal-domain')?.value || 'Travail';
            const date = this.container.querySelector('#vb-goal-date')?.value || '';
            if (title) {
                data.goals.push({ title, domain, date, done: false });
                await this._saveData(data);
                this.render();
            }
        });
        this.container.querySelectorAll('.vb-toggle-goal').forEach(btn => {
            btn.addEventListener('click', async () => {
                const g = data.goals[Number(btn.getAttribute('data-idx'))];
                if (g) g.done = !g.done;
                await this._saveData(data);
                this.render();
            });
        });
        this.container.querySelectorAll('.vb-del-goal').forEach(btn => {
            btn.addEventListener('click', async () => {
                data.goals.splice(Number(btn.getAttribute('data-idx')), 1);
                await this._saveData(data);
                this.render();
            });
        });

        // 52 weeks -> open 7 days panel
        this.container.querySelectorAll('.vb-week-cell').forEach(cell => {
            cell.addEventListener('click', () => {
                const i = Number(cell.getAttribute('data-week'));
                this.selectedWeek = this.selectedWeek === i ? null : i;
                this.render();
            });
        });
        this.container.querySelector('#vb-close-week')?.addEventListener('click', () => {
            this.selectedWeek = null;
            this.render();
        });
        this.container.querySelectorAll('.vb-day-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const di = Number(btn.getAttribute('data-day'));
                if (this.selectedWeek !== null && this.selectedDomain !== 'Tout') {
                    const target = data.weeksByDomain[this.selectedDomain];
                    if (target && target[this.selectedWeek]) {
                        target[this.selectedWeek][di] = !target[this.selectedWeek][di];
                        await this._saveData(data);
                        this.render();
                    }
                }
            });
        });
    }
}
