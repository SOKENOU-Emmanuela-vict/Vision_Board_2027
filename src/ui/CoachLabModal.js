import { escapeHtml } from '../utils/html.js';
import { Motion } from './motion.js';
import { Event } from '../models/Event.js';

/**
 * CoachLabModal
 * Atelier double usage (Apprendre IA / ML / Databases tout en formant son Coach de développement).
 * S'appuie sur KnowledgeEngine (base de fiches/chunks) et KnowledgeRetriever (TF-IDF + cosinus).
 */
export class CoachLabModal {
    constructor(app) {
        this.app = app;
        this.modalId = 'coach-ai-lab-modal';
        this.activeTab = 'db'; // 'db' | 'ml'
        this.lastQuery = '';
        this.lastResults = [];
        this.feedback = '';
    }

    _ensureOverlay() {
        if (typeof document === 'undefined') return null;
        let el = document.getElementById(this.modalId);
        if (!el) {
            el = document.createElement('div');
            el.id = this.modalId;
            el.className = 'academic-modal-overlay hidden';
            document.body.appendChild(el);
            el.addEventListener('click', (e) => {
                if (e.target === el) this.close();
            });
        }
        return el;
    }

    async open() {
        const el = this._ensureOverlay();
        if (!el) return;
        this.feedback = '';
        await this.render();
        el.hidden = false;
        el.style.display = '';
        el.classList.remove('hidden');
        Motion.modalOpen(el);
    }

    close() {
        if (typeof document === 'undefined') return;
        const el = document.getElementById(this.modalId);
        if (!el) return;
        el.classList.add('hidden');
        el.hidden = true;
    }

    async render() {
        const el = this._ensureOverlay();
        if (!el) return;

        const ke = this.app?.knowledgeEngine;
        const kr = this.app?.knowledgeRetriever;
        const docs = ke ? await ke.getDocuments() : [];
        const devDocs = docs.filter(d => d.metadata?.category === 'coach_dev_lab' || d.type === 'dev_note');
        const stats = kr && typeof kr.analyzeCorpus === 'function'
            ? await kr.analyzeCorpus()
            : { documentsCount: docs.length, chunksCount: 0, vocabularySize: 0, topTerms: [] };

        const tabStyle = (active) => `flex:1; padding:0.5rem 0.75rem; border-radius:8px; border:1px solid ${active ? 'var(--accent-primary, #2563eb)' : 'var(--border-subtle, #cbd5e1)'}; background:${active ? 'rgba(37, 99, 235, 0.1)' : 'transparent'}; font-weight:600; cursor:pointer; color:var(--text-primary); font-size:0.84rem;`;

        el.innerHTML = `
            <div class="academic-modal-window" style="max-width:720px; width:94vw;">
                <div class="academic-modal-header">
                    <h3 class="academic-modal-title">
                        <i class="bi bi-cpu-fill"></i>
                        <span>Lab IA, Machine Learning & Bases de données (Coach Dev)</span>
                    </h3>
                    <button type="button" id="lab-modal-close" class="academic-modal-close-btn" aria-label="Fermer">&times;</button>
                </div>
                <div class="academic-modal-body" style="max-height:76vh; overflow-y:auto;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap; padding:0.75rem; border-radius:10px; background:rgba(37,99,235,0.06); border:1px solid rgba(37,99,235,0.2); margin-bottom:0.9rem;">
                        <div style="font-size:0.82rem; color:var(--text-secondary);">
                            <strong>Corpus indexé :</strong> ${stats.documentsCount} doc(s) (${devDocs.length} fiche(s) Dev) · ${stats.chunksCount} segments · ${stats.vocabularySize} termes appris (TF-IDF)
                        </div>
                        <button type="button" id="btn-lab-schedule-session" class="btn btn-primary btn-sm">
                            <i class="bi bi-calendar-plus"></i> Planifier une séance Lab (45 min)
                        </button>
                    </div>

                    <div style="display:flex; gap:0.5rem; margin-bottom:1rem;">
                        <button type="button" id="tab-lab-db" style="${tabStyle(this.activeTab === 'db')}">
                            <i class="bi bi-database-add"></i> Base de données & Fiches Dev
                        </button>
                        <button type="button" id="tab-lab-ml" style="${tabStyle(this.activeTab === 'ml')}">
                            <i class="bi bi-graph-up-arrow"></i> Machine Learning (TF-IDF & Cosinus)
                        </button>
                    </div>

                    ${this.feedback ? `<div style="margin-bottom:0.75rem; padding:0.55rem 0.75rem; border-radius:8px; background:rgba(16,185,129,0.12); color:#047857; font-size:0.83rem; font-weight:600;">${escapeHtml(this.feedback)}</div>` : ''}

                    ${this.activeTab === 'db' ? `
                        <form id="form-lab-add-doc" style="display:flex; flex-direction:column; gap:0.65rem; padding:0.85rem; border:1px solid var(--border-subtle, #e2e8f0); border-radius:10px; margin-bottom:1rem;">
                            <div style="display:grid; grid-template-columns:1fr 180px; gap:0.6rem;">
                                <input type="text" id="lab-doc-title" class="form-input" required placeholder="Titre (ex: Optimisation requêtes SQL / Eloquent N+1)">
                                <select id="lab-doc-stack" class="form-input">
                                    <option value="Laravel / PHP">Laravel / PHP</option>
                                    <option value="JavaScript / React">JavaScript / React</option>
                                    <option value="SQL / Databases">SQL / Databases</option>
                                    <option value="IA / Machine Learning">IA / Machine Learning</option>
                                    <option value="IoT / Arduino">IoT / Arduino</option>
                                </select>
                            </div>
                            <textarea id="lab-doc-content" class="form-input" rows="4" required placeholder="Colle ici tes règles, schémas de tables, bonnes pratiques ou erreurs fréquentes que ton Coach doit utiliser pour te guider..."></textarea>
                            <div style="display:flex; justify-content:flex-end;">
                                <button type="submit" class="btn btn-primary btn-sm">
                                    <i class="bi bi-plus-circle"></i> Enregistrer & Vectoriser dans la DB
                                </button>
                            </div>
                        </form>

                        <div style="font-weight:700; font-size:0.86rem; margin-bottom:0.5rem;">Fiches enregistrées dans ta Base Coach Dev (${devDocs.length})</div>
                        <div style="display:flex; flex-direction:column; gap:0.5rem;">
                            ${devDocs.length > 0 ? devDocs.map(d => `
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; padding:0.65rem 0.8rem; border:1px solid var(--border-subtle, #e2e8f0); border-radius:8px;">
                                    <div>
                                        <strong style="font-size:0.86rem;">${escapeHtml(d.title)}</strong>
                                        <div style="font-size:0.75rem; color:var(--text-secondary);">
                                            Stack : ${escapeHtml(d.metadata?.stack || 'Dev')} · ${d.metadata?.chunkCount || 1} segment(s) indexé(s)
                                        </div>
                                    </div>
                                    <button type="button" class="btn btn-outline btn-sm btn-lab-delete-doc" data-doc-id="${escapeHtml(d.id)}" title="Supprimer de la base">
                                        <i class="bi bi-trash"></i>
                                    </button>
                                </div>
                            `).join('') : '<p style="font-size:0.82rem; color:var(--text-secondary);">Aucune fiche Dev pour le moment. Ajoute ta première fiche Laravel, SQL, JS/React ou ML ci-dessus.</p>'}
                        </div>
                    ` : `
                        <div style="padding:0.85rem; border:1px solid var(--border-subtle, #e2e8f0); border-radius:10px; margin-bottom:0.9rem;">
                            <div style="font-weight:700; font-size:0.88rem; margin-bottom:0.35rem;">
                                Tester la similarité vectorielle (TF-IDF + Cosinus)
                            </div>
                            <p style="font-size:0.78rem; color:var(--text-secondary); margin-top:0;">
                                Pose une question technique : le moteur vectorise ta requête, calcule la similarité cosinus sur tes segments en base et montre les scores appris.
                            </p>
                            <form id="form-lab-ml-test" style="display:flex; gap:0.5rem;">
                                <input type="text" id="lab-ml-query" class="form-input" value="${escapeHtml(this.lastQuery)}" placeholder="Ex: Comment éviter le problème N+1 dans Laravel ?">
                                <button type="submit" class="btn btn-primary btn-sm">Tester ML</button>
                            </form>
                        </div>

                        ${stats.topTerms.length > 0 ? `
                            <div style="margin-bottom:0.9rem;">
                                <div style="font-weight:700; font-size:0.82rem; margin-bottom:0.4rem;">Vocabulaire pondéré (IDF du corpus)</div>
                                <div style="display:flex; flex-wrap:wrap; gap:0.35rem;">
                                    ${stats.topTerms.map(t => `<span class="badge badge-secondary" style="font-size:0.72rem;">${escapeHtml(t.term)} · df:${t.df} · idf:${t.idf}</span>`).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <div style="display:flex; flex-direction:column; gap:0.55rem;">
                            ${this.lastResults.length > 0 ? this.lastResults.map(r => `
                                <div style="padding:0.7rem; border:1px solid var(--border-subtle, #e2e8f0); border-radius:8px; background:var(--bg-surface-alt, #f8fafc);">
                                    <div style="display:flex; justify-content:space-between; font-size:0.76rem; font-weight:700; color:#1d4ed8; margin-bottom:0.3rem;">
                                        <span>Score global : ${r.score} (Cosinus : ${r.cosineSimilarity} · Lexical : ${r.lexicalScore})</span>
                                        <span>Mots : ${escapeHtml((r.matchedTerms || []).join(', ') || 'sémantique')}</span>
                                    </div>
                                    <div style="font-size:0.8rem; color:var(--text-primary);">${escapeHtml(r.chunk.content.slice(0, 260))}${r.chunk.content.length > 260 ? '...' : ''}</div>
                                </div>
                            `).join('') : (this.lastQuery ? '<p style="font-size:0.82rem; color:var(--text-secondary);">Aucun segment correspondant trouvé. Ajoute d\'abord une fiche dans l\'onglet Base de données.</p>' : '')}
                        </div>
                    `}
                </div>
            </div>
        `;

        this._bindEvents(el);
    }

    _bindEvents(el) {
        el.querySelector('#lab-modal-close')?.addEventListener('click', () => this.close());
        el.querySelector('#tab-lab-db')?.addEventListener('click', () => {
            this.activeTab = 'db';
            this.render();
        });
        el.querySelector('#tab-lab-ml')?.addEventListener('click', () => {
            this.activeTab = 'ml';
            this.render();
        });

        el.querySelector('#form-lab-add-doc')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const title = (el.querySelector('#lab-doc-title')?.value || '').trim();
            const stack = el.querySelector('#lab-doc-stack')?.value || 'Dev';
            const content = (el.querySelector('#lab-doc-content')?.value || '').trim();
            if (!title || !content || !this.app?.knowledgeEngine) return;

            try {
                const res = await this.app.knowledgeEngine.ingestDocument(
                    `[${stack}] ${title}\n\n${content}`,
                    { title: `[${stack}] ${title}`, type: 'dev_note', category: 'coach_dev_lab', stack },
                    {},
                    { replace: true }
                );
                this.feedback = `Fiche enregistrée et découpée en ${res.chunks.length} segment(s) pour le Coach.`;
                await this.render();
            } catch (err) {
                alert('Erreur enregistrement fiche : ' + err.message);
            }
        });

        el.querySelectorAll('.btn-lab-delete-doc').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-doc-id');
                if (id && this.app?.knowledgeEngine && confirm('Supprimer cette fiche de la base du Coach ?')) {
                    await this.app.knowledgeEngine.deleteDocument(id);
                    this.feedback = 'Fiche supprimée de la base.';
                    await this.render();
                }
            });
        });

        el.querySelector('#form-lab-ml-test')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const q = (el.querySelector('#lab-ml-query')?.value || '').trim();
            if (!q || !this.app?.knowledgeRetriever) return;
            this.lastQuery = q;
            this.lastResults = (await this.app.knowledgeRetriever.search(q)).slice(0, 5);
            await this.render();
        });

        el.querySelector('#btn-lab-schedule-session')?.addEventListener('click', async () => {
            if (!this.app?.planningEngine) return;
            const dateStr = this.app.getPedagogicalDate ? this.app.getPedagogicalDate() : new Date().toLocaleDateString('fr-CA');
            const existing = await this.app.planningEngine.getEvents();
            const occupied = existing.filter(ev => ev.date === dateStr && ev.startTime);
            const candidates = ['16:00', '17:00', '19:00', '20:30', '09:00', '10:30', '14:00'];
            let chosen = '19:00';
            for (const c of candidates) {
                const [ch, cm] = c.split(':').map(Number);
                const cs = ch * 60 + cm;
                const ce = cs + 45;
                const clash = occupied.some(ev => {
                    const [sh, sm] = String(ev.startTime).split(':').map(Number);
                    const [eh, em] = String(ev.endTime || ev.startTime).split(':').map(Number);
                    const os = sh * 60 + sm;
                    const oe = Math.max(os + 15, eh * 60 + em);
                    return cs < oe && ce > os;
                });
                if (!clash) {
                    chosen = c;
                    break;
                }
            }
            const [h, m] = chosen.split(':').map(Number);
            const endTot = h * 60 + m + 45;
            const endTime = `${String(Math.floor(endTot / 60)).padStart(2, '0')}:${String(endTot % 60).padStart(2, '0')}`;
            await this.app.planningEngine.saveEvent(new Event({
                title: 'Lab IA, ML & Databases (Coach Dev)',
                date: dateStr,
                startTime: chosen,
                endTime,
                type: 'project',
                impact: 'bloc',
                lockStatus: 'flexible',
                priority: 'high',
                source: 'coach_lab',
                notes: 'Séance double : modéliser la DB Dev + tester le scoring TF-IDF du Coach.'
            }));
            if (this.app.refreshCalendarData) await this.app.refreshCalendarData();
            this.feedback = `Séance Lab IA & DB planifiée aujourd'hui de ${chosen} à ${endTime}.`;
            await this.render();
        });
    }
}
