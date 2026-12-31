import { loadState, saveState } from './storage.js';

const DOMAINS = ['Tout', 'Corps', 'Esprit', 'Amour', 'Travail', 'Argent', 'Joie'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = null;
let view = 'vision';
let goalFilter = 'Tout';

function setTheme(theme) {
  state.theme = theme;
  document.body.setAttribute('data-theme', theme);
  saveState(state);
}

function renderVision() {
  const doneWeeks = state.weeks52.filter(Boolean).length;
  return `
    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <div>
          <span class="tag">Mot de l'année 2027</span>
          <h2 style="margin-top:6px;">${esc(state.profile.wordOfYear || 'À définir')}</h2>
          <p class="subtitle">${esc(state.profile.affirmation || 'Ajoute ton affirmation du jour dans Profil.')}</p>
        </div>
        <button class="btn btn-sm" id="btn-edit-word">Modifier</button>
      </div>
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between; margin-bottom:10px;">
        <h3>Vision Board</h3>
        <span class="tag">${state.visionItems.length} image(s)</span>
      </div>
      <form id="form-vision" class="row" style="margin-bottom:14px;">
        <input class="input" id="vis-title" placeholder="Titre (ex. Diplôme, Voyage, Projet...)" style="flex:2;" required>
        <select class="select" id="vis-domain" style="flex:1;">
          ${DOMAINS.slice(1).map((d) => `<option value="${d}">${d}</option>`).join('')}
        </select>
        <input type="file" class="input" id="vis-file" accept="image/*" style="flex:2;">
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
      ${state.visionItems.length === 0
        ? '<p class="empty">Aucune image pour le moment. Ajoute tes inspirations 2027.</p>'
        : `<div class="grid-3">${state.visionItems.map((it, i) => `
            <div class="vision-item">
              ${it.img ? `<img src="${it.img}" alt="${esc(it.title)}">` : ''}
              <div class="vision-item-body">
                <div><strong>${esc(it.title)}</strong><br><span class="tag">${esc(it.domain)}</span></div>
                <button class="btn btn-sm" data-del-vision="${i}">✕</button>
              </div>
            </div>`).join('')}</div>`}
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <h3>Tes 52 semaines</h3>
        <span class="tag">${doneWeeks} / 52</span>
      </div>
      <div class="heatmap">
        ${state.weeks52.map((d, i) => `<div class="heat-cell ${d ? 'done' : ''}" data-week="${i}" title="Semaine ${i + 1}"></div>`).join('')}
      </div>
    </div>
  `;
}

function renderGoals() {
  const list = state.goals.filter((g) => goalFilter === 'Tout' || g.domain === goalFilter);
  return `
    <div class="card">
      <h3 style="margin-bottom:10px;">Ajouter un objectif 2027</h3>
      <form id="form-goal" class="row">
        <input class="input" id="goal-title" placeholder="Objectif..." style="flex:2;" required>
        <select class="select" id="goal-domain" style="flex:1;">
          ${DOMAINS.slice(1).map((d) => `<option value="${d}">${d}</option>`).join('')}
        </select>
        <input type="date" class="input" id="goal-date" style="flex:1;">
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
    </div>
    <div class="chips">
      ${DOMAINS.map((d) => `<button class="chip ${goalFilter === d ? 'active' : ''}" data-filter="${d}">${d}</button>`).join('')}
    </div>
    ${list.length === 0
      ? '<div class="card"><p class="empty">Aucun objectif dans cette catégorie.</p></div>'
      : `<div class="grid-2">${list.map((g) => {
          const idx = state.goals.indexOf(g);
          return `<div class="card" style="margin:0;">
            <div class="row" style="justify-content:space-between;">
              <span class="tag">${esc(g.domain)}</span>
              <button class="btn btn-sm" data-del-goal="${idx}">✕</button>
            </div>
            <h3 style="margin:8px 0 4px;">${esc(g.title)}</h3>
            <p class="subtitle">${g.date ? `Échéance : ${esc(g.date)}` : 'Sans échéance'}</p>
            <div class="progress"><div class="progress-fill" style="width:${g.done ? 100 : 0}%"></div></div>
            <button class="btn btn-sm" style="margin-top:10px;" data-toggle-goal="${idx}">${g.done ? '✓ Atteint' : 'Marquer atteint'}</button>
          </div>`;
        }).join('')}</div>`}
  `;
}

function renderPlanning() {
  return `
    <div class="card">
      <h3 style="margin-bottom:10px;">Ajouter un événement</h3>
      <form id="form-event" class="row">
        <input class="input" id="ev-title" placeholder="Hackathon, Anniversaire, Concours, Exposé..." style="flex:2;" required>
        <input type="date" class="input" id="ev-date" style="flex:1;" required>
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
    </div>
    <div class="card">
      <h3>Événements 2027</h3>
      ${state.events.length === 0
        ? '<p class="empty">Aucun événement enregistré.</p>'
        : state.events.map((ev, i) => `
            <div class="row" style="justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border);">
              <div><strong>${esc(ev.title)}</strong> <span class="tag">${esc(ev.date)}</span></div>
              <button class="btn btn-sm" data-del-ev="${i}">✕</button>
            </div>`).join('')}
    </div>
  `;
}

function renderSchool() {
  return `
    <div class="card">
      <h3 style="margin-bottom:10px;">Mes matières / cours</h3>
      <form id="form-course" class="row">
        <input class="input" id="course-name" placeholder="Nom de la matière" style="flex:2;" required>
        <input class="input" id="course-grade" placeholder="Note /20 (optionnel)" style="flex:1;">
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
    </div>
    <div class="card">
      ${state.courses.length === 0
        ? '<p class="empty">Aucune matière ajoutée.</p>'
        : state.courses.map((c, i) => `
            <div class="row" style="justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border);">
              <div><strong>${esc(c.name)}</strong> ${c.grade ? `<span class="tag">${esc(c.grade)}/20</span>` : ''}</div>
              <button class="btn btn-sm" data-del-course="${i}">✕</button>
            </div>`).join('')}
    </div>
  `;
}

function renderLife() {
  return `
    <div class="card">
      <h3 style="margin-bottom:10px;">Habitudes</h3>
      <form id="form-habit" class="row" style="margin-bottom:10px;">
        <input class="input" id="habit-title" placeholder="Ex. Boire 2L d'eau, Lire 15 min..." style="flex:2;" required>
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
      ${state.habits.length === 0
        ? '<p class="empty">Aucune habitude.</p>'
        : state.habits.map((h, i) => `
            <div class="row" style="justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border);">
              <label style="cursor:pointer;"><input type="checkbox" data-toggle-habit="${i}" ${h.done ? 'checked' : ''}> ${esc(h.title)}</label>
              <button class="btn btn-sm" data-del-habit="${i}">✕</button>
            </div>`).join('')}
    </div>
    <div class="card">
      <h3 style="margin-bottom:8px;">Journal</h3>
      <textarea class="textarea" id="life-journal" placeholder="Écris tes pensées, victoires et gratitudes...">${esc(state.journal)}</textarea>
      <button class="btn btn-primary btn-sm" id="btn-save-journal" style="margin-top:8px;">Enregistrer</button>
    </div>
  `;
}

function renderBackup() {
  return `
    <div class="card">
      <h3>Sauvegarde & Restauration</h3>
      <p class="subtitle">Toutes tes données restent sur cet appareil. Exporte un fichier JSON pour ne rien perdre.</p>
      <div class="row" style="margin-top:12px;">
        <button class="btn btn-primary" id="btn-export">Exporter mes données (.json)</button>
        <label class="btn" style="cursor:pointer;">Importer (.json)<input type="file" id="input-import" accept=".json" hidden></label>
      </div>
    </div>
  `;
}

function render() {
  const titles = {
    vision: ['Vision Board 2027', 'Visualise ton année et tes 52 semaines'],
    goals: ['Objectifs 2027', 'Par domaine de vie'],
    planning: ['Planning', 'Tes événements marquants de 2027'],
    school: ['École', 'Matières et notes'],
    life: ['Vie', 'Habitudes et journal'],
    backup: ['Sauvegarde', 'Export et import local']
  };
  const bodyMap = { vision: renderVision, goals: renderGoals, planning: renderPlanning, school: renderSchool, life: renderLife, backup: renderBackup };
  document.getElementById('app').innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">Vision 2027</div>
        <nav class="nav">
          ${Object.keys(titles).map((k) => `<button class="nav-btn ${view === k ? 'active' : ''}" data-nav="${k}">${titles[k][0]}</button>`).join('')}
        </nav>
        <button class="btn btn-sm" id="btn-theme">${state.theme === 'light' ? 'Mode sombre (prune)' : 'Mode clair (bordeaux)'}</button>
      </aside>
      <main class="main">
        <div class="topbar">
          <div>
            <h1>${titles[view][0]}</h1>
            <div class="subtitle">${titles[view][1]}</div>
          </div>
        </div>
        ${bodyMap[view]()}
      </main>
    </div>
  `;
  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-nav]').forEach((b) => b.onclick = () => { view = b.dataset.nav; render(); });
  document.getElementById('btn-theme').onclick = () => { setTheme(state.theme === 'light' ? 'dark' : 'light'); render(); };

  const editWord = document.getElementById('btn-edit-word');
  if (editWord) editWord.onclick = () => {
    const w = prompt("Ton mot de l'année 2027 :", state.profile.wordOfYear || '');
    const a = prompt('Ton affirmation du jour :', state.profile.affirmation || '');
    if (w !== null) state.profile.wordOfYear = w.trim();
    if (a !== null) state.profile.affirmation = a.trim();
    saveState(state); render();
  };

  const formVision = document.getElementById('form-vision');
  if (formVision) formVision.onsubmit = async (e) => {
    e.preventDefault();
    const title = document.getElementById('vis-title').value.trim();
    const domain = document.getElementById('vis-domain').value;
    const file = document.getElementById('vis-file').files[0];
    let img = '';
    if (file) {
      img = await new Promise((r) => { const rd = new FileReader(); rd.onload = () => r(rd.result || ''); rd.readAsDataURL(file); });
    }
    state.visionItems.push({ title, domain, img });
    saveState(state); render();
  };
  document.querySelectorAll('[data-del-vision]').forEach((b) => b.onclick = () => {
    state.visionItems.splice(Number(b.dataset.delVision), 1); saveState(state); render();
  });
  document.querySelectorAll('[data-week]').forEach((c) => c.onclick = () => {
    const i = Number(c.dataset.week); state.weeks52[i] = !state.weeks52[i]; saveState(state); render();
  });

  const formGoal = document.getElementById('form-goal');
  if (formGoal) formGoal.onsubmit = (e) => {
    e.preventDefault();
    state.goals.push({
      title: document.getElementById('goal-title').value.trim(),
      domain: document.getElementById('goal-domain').value,
      date: document.getElementById('goal-date').value,
      done: false
    });
    saveState(state); render();
  };
  document.querySelectorAll('[data-filter]').forEach((b) => b.onclick = () => { goalFilter = b.dataset.filter; render(); });
  document.querySelectorAll('[data-toggle-goal]').forEach((b) => b.onclick = () => {
    const g = state.goals[Number(b.dataset.toggleGoal)]; g.done = !g.done; saveState(state); render();
  });
  document.querySelectorAll('[data-del-goal]').forEach((b) => b.onclick = () => {
    state.goals.splice(Number(b.dataset.delGoal), 1); saveState(state); render();
  });

  const formEv = document.getElementById('form-event');
  if (formEv) formEv.onsubmit = (e) => {
    e.preventDefault();
    state.events.push({ title: document.getElementById('ev-title').value.trim(), date: document.getElementById('ev-date').value });
    saveState(state); render();
  };
  document.querySelectorAll('[data-del-ev]').forEach((b) => b.onclick = () => {
    state.events.splice(Number(b.dataset.delEv), 1); saveState(state); render();
  });

  const formCourse = document.getElementById('form-course');
  if (formCourse) formCourse.onsubmit = (e) => {
    e.preventDefault();
    state.courses.push({ name: document.getElementById('course-name').value.trim(), grade: document.getElementById('course-grade').value.trim() });
    saveState(state); render();
  };
  document.querySelectorAll('[data-del-course]').forEach((b) => b.onclick = () => {
    state.courses.splice(Number(b.dataset.delCourse), 1); saveState(state); render();
  });

  const formHabit = document.getElementById('form-habit');
  if (formHabit) formHabit.onsubmit = (e) => {
    e.preventDefault();
    state.habits.push({ title: document.getElementById('habit-title').value.trim(), done: false });
    saveState(state); render();
  };
  document.querySelectorAll('[data-toggle-habit]').forEach((c) => c.onchange = () => {
    state.habits[Number(c.dataset.toggleHabit)].done = c.checked; saveState(state);
  });
  document.querySelectorAll('[data-del-habit]').forEach((b) => b.onclick = () => {
    state.habits.splice(Number(b.dataset.delHabit), 1); saveState(state); render();
  });

  const saveJournal = document.getElementById('btn-save-journal');
  if (saveJournal) saveJournal.onclick = () => {
    state.journal = document.getElementById('life-journal').value; saveState(state);
  };

  const btnExport = document.getElementById('btn-export');
  if (btnExport) btnExport.onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vision_board_2027_backup.json';
    a.click();
  };
  const inputImport = document.getElementById('input-import');
  if (inputImport) inputImport.onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      state = { ...state, ...data };
      await saveState(state);
      render();
    } catch { alert('Fichier JSON invalide.'); }
  };
}

(async () => {
  state = await loadState();
  document.body.setAttribute('data-theme', state.theme || 'light');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  render();
})();
