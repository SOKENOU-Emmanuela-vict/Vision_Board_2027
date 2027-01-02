import assert from 'node:assert';
import { App } from './src/core/App.js';
import { isSafeRasterImageUrl } from './src/ui/VisionBoardView.js';

class MockStorage {
    constructor(initial = {}) {
        this.map = new Map(Object.entries(initial));
        this.failOnSaveKey = null;
    }
    async getAllKeys() { return [...this.map.keys()]; }
    async loadData(k) { return this.map.has(k) ? JSON.parse(JSON.stringify(this.map.get(k))) : null; }
    async saveData(k, v) {
        if (this.failOnSaveKey && k === this.failOnSaveKey) {
            throw new Error('Disque simulé plein');
        }
        this.map.set(k, JSON.parse(JSON.stringify(v)));
    }
    async removeData(k) { this.map.delete(k); }
}

const makeApp = (initial = {}) => {
    const app = new App();
    app.storage = new MockStorage(initial);
    return app;
};

let passed = 0;
async function test(name, fn) {
    try {
        await fn();
        passed++;
        console.log(`✅ PASS: ${name}`);
    } catch (e) {
        console.error(`❌ FAIL: ${name} ->`, e.message);
        process.exitCode = 1;
    }
}

const VALID_JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const VALID_PNG  = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const VALID_WEBP = 'data:image/webp;base64,UklGRh4AAABXRUJQ';
const VALID_GIF  = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// 1. Import d'une sauvegarde valide (avec vision_board_2027)
await test('1. Import sauvegarde valide avec vision_board_2027', async () => {
    const app = makeApp();
    const count = await app.importAllData({
        _meta: { format: 1 },
        vision_board_2027: {
            wordOfYear: 'Sérénité',
            affirmation: 'Je progresse chaque jour.',
            photos: [{ title: 'Plage', domain: 'Joie', img: VALID_JPEG }],
            goals: [{ title: 'Sport', domain: 'Corps', date: '2027-06-01', done: false }],
            weeks52: Array.from({ length: 52 }, () => Array(7).fill(false))
        }
    });
    assert.strictEqual(count, 1);
    const saved = await app.storage.loadData('vision_board_2027');
    assert.strictEqual(saved.wordOfYear, 'Sérénité');
    assert.strictEqual(saved.goals.length, 1);
});

// 2. Import d'une ancienne sauvegarde valide (sans vision_board_2027)
await test('2. Import ancienne sauvegarde valide (rétrocompatibilité)', async () => {
    const app = makeApp();
    const count = await app.importAllData({
        user_profile: { name: 'Claire' },
        events: [{ id: 'ev1', title: 'Rencontre' }]
    });
    assert.strictEqual(count, 2);
    const prof = await app.storage.loadData('user_profile');
    assert.strictEqual(prof.name, 'Claire');
});

// 3. Rejet d'une sauvegarde malformée
await test('3. Rejet sauvegarde malformée (tableau, null, clé inconnue)', async () => {
    const app = makeApp();
    await assert.rejects(() => app.importAllData(null), /invalide/i);
    await assert.rejects(() => app.importAllData([]), /invalide/i);
    await assert.rejects(() => app.importAllData({ unknown_only: 123 }), /invalide/i);
    await assert.rejects(() => app.importAllData({ vision_board_2027: 'bad' }), /invalide/i);
});

// 4. Rejet de goals: [null]
await test('4. Rejet strict de goals: [null]', async () => {
    const app = makeApp();
    await assert.rejects(
        () => app.importAllData({ vision_board_2027: { goals: [null] } }),
        /goals\[0\]/i
    );
});

// 5. Rejet d'une image contenant une charge XSS
await test('5. Rejet des charges XSS dans les images (SVG, javascript:, onerror)', async () => {
    const app = makeApp();
    const payloads = [
        'javascript:alert(1)',
        'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
        'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        'data:image/png;base64,abc" onerror="alert(1)'
    ];
    for (const bad of payloads) {
        assert.strictEqual(isSafeRasterImageUrl(bad), false, `Doit bloquer: ${bad}`);
        await assert.rejects(
            () => app.importAllData({ vision_board_2027: { photos: [{ title: 'X', domain: 'Joie', img: bad }] } }),
            /non autoris|dangereux/i
        );
    }
});

// 6. Conservation des photos JPEG, PNG, WebP et GIF
await test('6. Conservation des photos légitimes JPEG, PNG, WebP, GIF', async () => {
    const app = makeApp();
    const photos = [
        { title: 'JPEG', domain: 'Joie', img: VALID_JPEG },
        { title: 'PNG',  domain: 'Corps', img: VALID_PNG },
        { title: 'WEBP', domain: 'Esprit', img: VALID_WEBP },
        { title: 'GIF',  domain: 'Amour', img: VALID_GIF }
    ];
    await app.importAllData({ vision_board_2027: { photos } });
    const saved = await app.storage.loadData('vision_board_2027');
    assert.strictEqual(saved.photos.length, 4);
    for (const p of saved.photos) {
        assert.strictEqual(isSafeRasterImageUrl(p.img), true);
    }
});

// 7 & 8. Remplacement réel et absence de fusion involontaire
await test('7 & 8. Remplacement réel (suppression des anciennes clés absentes de la sauvegarde)', async () => {
    const app = makeApp({
        user_profile: { name: 'Ancienne' },
        events: [{ id: 'old_ev', title: 'Ancien événement' }],
        vision_board_2027: { wordOfYear: 'Avant', goals: [], photos: [] }
    });
    await app.importAllData({
        vision_board_2027: { wordOfYear: 'Après', goals: [], photos: [] }
    });
    const keys = await app.storage.getAllKeys();
    assert.deepStrictEqual(keys, ['vision_board_2027']);
    const vb = await app.storage.loadData('vision_board_2027');
    assert.strictEqual(vb.wordOfYear, 'Après');
});

// 9. Absence de modification des données si la validation échoue
await test('9. Aucune modification des données si validation échoue', async () => {
    const app = makeApp({
        user_profile: { name: 'Intact' },
        vision_board_2027: { wordOfYear: 'Initial', goals: [], photos: [] }
    });
    await assert.rejects(
        () => app.importAllData({ vision_board_2027: { goals: [null] } })
    );
    const prof = await app.storage.loadData('user_profile');
    const vb = await app.storage.loadData('vision_board_2027');
    assert.strictEqual(prof.name, 'Intact');
    assert.strictEqual(vb.wordOfYear, 'Initial');
});

// 10. Conservation de l'état précédent (rollback) en cas d'échec pendant l'import
await test('10. Rollback complet vers état précédent si échec d\'écriture', async () => {
    const app = makeApp({
        user_profile: { name: 'AvantCrash' },
        events: [{ id: 'keep', title: 'À garder' }]
    });
    app.storage.failOnSaveKey = 'vision_board_2027';
    await assert.rejects(
        () => app.importAllData({
            vision_board_2027: { wordOfYear: 'Nouveau', goals: [], photos: [] }
        }),
        /Échec de l'import/i
    );
    app.storage.failOnSaveKey = null;
    const prof = await app.storage.loadData('user_profile');
    const evs = await app.storage.loadData('events');
    const vb = await app.storage.loadData('vision_board_2027');
    assert.strictEqual(prof.name, 'AvantCrash');
    assert.strictEqual(evs[0].id, 'keep');
    assert.strictEqual(vb, null);
});

console.log(`\nRÉSULTAT LOT 2 : ${passed} / 9 blocs de tests (10 critères couverts) réussis.`);
