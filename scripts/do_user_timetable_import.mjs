import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function findChromeExecutable() {
    const candidates = [
        path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google/Chrome/Application/chrome.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
        path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe')
    ];
    for (const c of candidates) {
        if (c && fs.existsSync(c)) return c;
    }
    return null;
}

async function run() {
    const chromePath = findChromeExecutable();
    const port = 9348;
    const testProfile = 'C:\\Users\\HP\\AppData\\Local\\Temp\\chrome-import-profile-' + Date.now();

    const chromeProcess = spawn(chromePath, [
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${testProfile}`,
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--window-size=1440,900',
        'http://127.0.0.1:8125/'
    ]);

    try {
        let wsUrl = '';
        for (let i = 0; i < 30; i++) {
            await delay(500);
            try {
                const res = await new Promise((resolve, reject) => {
                    http.get(`http://127.0.0.1:${port}/json`, (r) => {
                        let data = '';
                        r.on('data', chunk => data += chunk);
                        r.on('end', () => resolve(JSON.parse(data)));
                    }).on('error', reject);
                });
                const pageTarget = res.find(t => t.type === 'page' && t.url.includes('8125')) || res[0];
                if (pageTarget && pageTarget.webSocketDebuggerUrl) {
                    wsUrl = pageTarget.webSocketDebuggerUrl;
                    break;
                }
            } catch (_) {}
        }

        if (!wsUrl) throw new Error("Impossible de se connecter au CDP Chrome");

        const ws = new WebSocket(wsUrl);
        await new Promise(res => ws.onopen = res);

        let msgId = 1;
        const send = (method, params = {}) => new Promise((resolve) => {
            const id = msgId++;
            const handler = (evt) => {
                const data = JSON.parse(evt.data);
                if (data.id === id) {
                    ws.removeEventListener('message', handler);
                    resolve(data.result);
                }
            };
            ws.addEventListener('message', handler);
            ws.send(JSON.stringify({ id, method, params }));
        });

        await send('Page.enable');
        await send('Runtime.enable');

        console.log("Attente de window.app...");
        await send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `new Promise(resolve => {
                const interval = setInterval(() => {
                    if (window.app && window.app.storage && window.app.planningEngine && window.app.chatHistoryEngine) {
                        clearInterval(interval);
                        resolve(true);
                    }
                }, 100);
            })`
        });

        // 1. Navigation vers l'écran Planning
        console.log("1. Navigation vers Planning...");
        await send('Runtime.evaluate', { expression: `window.app.renderView('planning');` });
        await delay(800);

        // 2. Ouvrir la modale d'import de l'emploi du temps
        console.log("2. Clic sur 'Importer l'emploi du temps'...");
        await send('Runtime.evaluate', {
            expression: `
                const btn = document.querySelector('#btn-import-timetable');
                if (btn) btn.click();
            `
        });
        await delay(600);

        // 3. Préparer l'emploi du temps complet de la semaine
        const scheduleText = [
            "Lundi 08:00-10:00 : Structures algébriques et applications (Amphi A) [Groupe 2]",
            "Mardi 10:00-12:00 : Approche orientée objet (Java/C++) (Salle TP 2) [Groupe 2]",
            "Mercredi 08:00-10:00 : Analyse numérique (Amphi B) [Groupe 2]",
            "Jeudi 14:00-16:00 : Bases de données relationnelles (Salle TP 1) [Groupe 2]",
            "Vendredi 10:00-12:00 : Systèmes d'exploitation (Amphi C) [Groupe 2]"
        ].join('\n');

        console.log("3. Analyse et aperçu de l'emploi du temps...");
        const injectResult = await send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `(async () => {
                try {
                    const rawText = ${JSON.stringify(scheduleText)};
                    const preview = await window.app.extractTimetableFromSource({
                        type: 'text',
                        text: rawText,
                        referenceDate: '2026-11-02'
                    });
                    
                    const modal = document.querySelector('#timetable-modal');
                    const content = document.querySelector('#timetable-modal-content');
                    const pv = window.app.router.views.planning;

                    pv.renderTimetablePreview(preview, content, {
                        close: () => { modal.style.display = 'none'; },
                        open: () => { modal.style.display = 'flex'; },
                        onSaved: () => {},
                        switchTab: () => {}
                    });

                    return {
                        success: true,
                        coursesCount: preview.coursesCount,
                        weekStart: preview.weekStart,
                        weekEnd: preview.weekEnd,
                        rowsInDom: content.querySelectorAll('tbody tr').length,
                        hasValidateBtn: !!content.querySelector('.tt-validate')
                    };
                } catch (e) {
                    return { success: false, error: e.message, stack: e.stack };
                }
            })()`,
            returnByValue: true
        });

        console.log("Aperçu généré:", JSON.stringify(injectResult.result && injectResult.result.value, null, 2));
        await delay(600);

        // Capture écran de l'aperçu
        const snapPreview = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync('docs/import/preview_timetable_csv.png', Buffer.from(snapPreview.data, 'base64'));
        console.log("✅ Capture de l'aperçu sauvegardée : docs/import/preview_timetable_csv.png");

        // 4. Validation des cours
        console.log("4. Validation des 5 cours de la semaine...");
        await send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `(async () => {
                const btnVal = document.querySelector('.tt-validate');
                if (btnVal) btnVal.click();
            })()`
        });
        await delay(1500);

        // 5. Fermer la modale
        await send('Runtime.evaluate', {
            expression: `
                const btnDone = document.querySelector('.tt-done');
                if (btnDone) btnDone.click();
                const modal = document.querySelector('#timetable-modal');
                if (modal) modal.style.display = 'none';
            `
        });
        await delay(500);

        // 6. Rafraîchir l'écran Planning
        await send('Runtime.evaluate', { expression: `window.app.renderView('planning');` });
        await delay(800);

        const snapPlanning = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync('docs/import/planning_after_import.png', Buffer.from(snapPlanning.data, 'base64'));
        console.log("✅ Capture Planning sauvegardée : docs/import/planning_after_import.png");

        // 7. Navigation vers le Coach
        console.log("7. Navigation vers l'écran Coach...");
        await send('Runtime.evaluate', { expression: `window.app.renderView('chat');` });
        await delay(800);

        // Reporter le check-in du jour
        console.log("Reporter le check-in...");
        await send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `window.app.sendChatMessage('plus tard');`
        });
        await delay(800);

        // Poser la question au Coach
        console.log("8. Question au coach : 'Quels sont mes cours cette semaine ?'");
        const chatReply = await send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `(async () => {
                await window.app.sendChatMessage("Quels sont mes cours cette semaine ?");
                const msgs = await window.app.chatHistoryEngine.getRecentMessages('default', 5);
                const last = msgs[msgs.length - 1];
                return last ? String(last.content) : '';
            })()`,
            returnByValue: true
        });

        console.log("\nRéponse du coach :\n--------------------------------");
        console.log(chatReply.result && chatReply.result.value);
        console.log("--------------------------------\n");

        const snapCoach = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync('docs/import/coach_after_import.png', Buffer.from(snapCoach.data, 'base64'));
        console.log("✅ Capture Coach sauvegardée : docs/import/coach_after_import.png");

        ws.close();
    } finally {
        if (chromeProcess) chromeProcess.kill();
    }
}

run().catch(console.error);
