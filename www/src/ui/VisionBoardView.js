import { escapeHtml } from '../utils/html.js';

const DOMAINS = [
    { key: 'Corps', color: '#8b3a4f' },
    { key: 'Esprit', color: '#6b1d35' },
    { key: 'Amour', color: '#a84f65' },
    { key: 'Travail', color: '#4a1525' },
    { key: 'Argent', color: '#7d4454' },
    { key: 'Joie', color: '#b86b7d' }
];

const STORAGE_KEY = 'vision_board_2027';

export class VisionBoardView {
    constructor(containerId, app) {
        this.container = typeof containerId === 'string' && typeof document !== 'undefined'
            ? document.getElementById(containerId)
            : (containerId || (typeof document !== 'undefined' ? document.getElementById('app-root') : null));
        this.app = app;
        this.selectedDomain = 'Tout';
        this.darkMode = false;
    }

    async _loadData() {
        const defaults = {
            wordOfYear: '',
            affirmation: '',
            photos: [],
            goals: [],
            weeks52: Array(52).fill(false)
        };
        try {
            const raw = this.app?.storage && typeof this.app.storage.loadData === 'function'
                ? await this.app.storage.loadData(STORAGE_KEY)
                : null;
            if (!raw || typeof raw !== 'object') return defaults;
            return {
                wordOfYear: raw.wordOfYear || '',
                affirmation: raw.affirmation || '',
                photos: Array.isArray(raw.photos) ? raw.photos : [],
                goals: Array.isArray(raw.goals) ? raw.goals : [],
                weeks52: Array.isArray(raw.weeks52) && raw.weeks52.length === 52 ? raw.weeks52 : Array(52).fill(false)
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

    _buildWheelSvg(wordOfYear) {
        const cx = 140, cy = 140, rOuter = 128, rInner = 48;
        const step = (Math.PI * 2) / DOMAINS.length;
        const slices = DOMAINS.map((d, i) => {
            const a0 = i * step - Math.PI / 2;
            const a1 = a0 + step;
            const x0 = cx + rOuter * Math.cos(a0);
            const y0 = cy + rOuter * Math.sin(a0);
            const x1 = cx + rOuter * Math.cos(a1);
            const y1 = cy + rOuter * Math.sin(a1);
            const ix0 = cx + rInner * Math.cos(a1);
            const iy0 = cy + rInner * Math.sin(a1);
            const ix1 = cx + rInner * Math.cos(a0);
            const iy1 = cy + rInner * Math.sin(a0);
            const mid = a0 + step / 2;
            const tx = cx + ((rOuter + rInner) / 2) * Math.cos(mid);
            const ty = cy + ((rOuter + rInner) / 2) * Math.sin(mid);
            const active = this.selectedDomain === d.key;
            const opacity = this.selectedDomain === 'Tout' || active ? '1' : '0.45';
            const path = `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L ${ix0.toFixed(1)} ${iy0.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${ix1.toFixed(1)} ${iy1.toFixed(1)} Z`;
            return `
                <g class="vb-wheel-slice" data-domain="${d.key}" style="cursor:pointer; opacity:${opacity}; transition:opacity 0.2s;">
                    <path d="${path}" fill="${d.color}" stroke="#faf6f2" stroke-width="${active ? '4' : '2'}"></path>
                    <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="#ffffff" font-size="12" font-weight="600">${d.key}</text>
                </g>
            `;
        }).join('');

        const centerText = wordOfYear ? wordOfYear.slice(0, 12) : '2027';
        return `
            <svg viewBox="0 0 280 280" style="width:260px; max-width:100%; height:auto; display:block; margin:0 auto;">
                ${slices}
                <circle cx="${cx}" cy="${cy}" r="${rInner - 2}" fill="#ffffff" stroke="#e5d8d0" stroke-width="2" class="vb-wheel-center" style="cursor:pointer;"></circle>
                <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="#6b1d35" font-size="10" font-weight="600">MON ANNÉE</text>
                <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="#2a181e" font-size="13" font-weight="700">${escapeHtml(centerText)}</text>
            </svg>
        `;
    }

    async render() {
        if (!this.container) return;
        const data = await this._loadData();
        const filteredPhotos = data.photos.filter(p => this.selectedDomain === 'Tout' || p.domain === this.selectedDomain);
        const filteredGoals = data.goals.filter(g => this.selectedDomain === 'Tout' || g.domain === this.selectedDomain);
        const doneWeeks = data.weeks52.filter(Boolean).length;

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
                <p style="margin:4px 0 0; color:${textMuted}; font-size:0.9rem;">Clique sur une part de la roue pour filtrer tes photos et objectifs.</p>
            </div>
            <button type="button" id="vb-edit-word" class="btn btn-sm" style="background:${accent}; color:${accentText}; border:none; border-radius:8px; padding:8px 14px; cursor:pointer; font-weight:600;">
                Définir mon mot & affirmation
            </button>
        </header>

        <!-- ROUE 2027 + AFFIRMATION -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:16px; margin-bottom:20px;">
            <div style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px; text-align:center;">
                ${this._buildWheelSvg(data.wordOfYear)}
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
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                <h2 style="font-family:Georgia, serif; margin:0; font-size:1.2rem; color:${textMain};">Mes photos d’inspiration (${filteredPhotos.length})</h2>
            </div>
            <form id="vb-form-photo" style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
                <input type="text" id="vb-photo-title" class="form-input" placeholder="Titre de l’image..." required style="flex:2; min-width:150px;">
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
                            ${p.img ? `<img src="${p.img}" alt="${escapeHtml(p.title)}" style="width:100%; height:150px; object-fit:cover; display:block;">` : ''}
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

        <!-- HEATMAP 52 SEMAINES -->
        <section style="background:${bgCard}; border:1px solid ${border}; border-radius:12px; padding:18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <h2 style="font-family:Georgia, serif; margin:0; font-size:1.2rem; color:${textMain};">Tes 52 semaines</h2>
                <span style="font-size:0.85rem; color:${accent}; font-weight:700;">${doneWeeks} / 52</span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(13, 1fr); gap:5px;">
                ${data.weeks52.map((done, i) => `
                    <div class="vb-week-cell" data-week="${i}" title="Semaine ${i + 1}" style="aspect-ratio:1; border-radius:4px; cursor:pointer; background:${done ? accent : bgAlt}; border:1px solid ${done ? accent : border};"></div>
                `).join('')}
            </div>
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
            const title = (this.container.querySelector('#vb-photo-title')?.value || '').trim();
            const domain = this.container.querySelector('#vb-photo-domain')?.value || 'Joie';
            const file = this.container.querySelector('#vb-photo-file')?.files?.[0];
            let img = '';
            if (file) {
                img = await new Promise((resolve) => {
                    const r = new FileReader();
                    r.onload = () => resolve(r.result || '');
                    r.onerror = () => resolve('');
                    r.readAsDataURL(file);
                });
            }
            if (title) {
                data.photos.push({ title, domain, img });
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

        // 52 weeks heatmap
        this.container.querySelectorAll('.vb-week-cell').forEach(cell => {
            cell.addEventListener('click', async () => {
                const i = Number(cell.getAttribute('data-week'));
                data.weeks52[i] = !data.weeks52[i];
                await this._saveData(data);
                this.render();
            });
        });
    }
}
