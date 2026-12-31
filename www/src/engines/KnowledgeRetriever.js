import { TextNormalizer } from './TextNormalizer.js';

const STOP_WORDS = new Set([
    'les', 'des', 'une', 'dans', 'pour', 'avec', 'sans', 'sur', 'par', 'que',
    'qui', 'est', 'sont', 'etre', 'avoir', 'faire', 'comment', 'quoi', 'pourquoi',
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'how', 'what'
]);

function tokenize(text) {
    return TextNormalizer.normalize(String(text || ''))
        .toLowerCase()
        .split(/[^a-z0-9_+#.-]+/i)
        .map(w => w.replace(/^[.-]+|[.-]+$/g, ''))
        .filter(w => w.length > 2 && !STOP_WORDS.has(w));
}

/**
 * KnowledgeRetriever
 * Responsabilité : Recherche hybride (Lexical + TF-IDF Vector Cosinus), scoring, filtrage et contexte borné.
 * DATA > RETRIEVAL > CONTEXT > COMMAND
 */
export class KnowledgeRetriever {
    constructor(knowledgeEngine) {
        this.knowledgeEngine = knowledgeEngine;
    }

    /**
     * Calcule les poids TF-IDF du corpus de chunks (apprentissage vectoriel sur la base de connaissances).
     */
    buildTfIdfModel(chunks) {
        const list = Array.isArray(chunks) ? chunks : [];
        const docCount = list.length;
        const df = new Map();
        const chunkTokens = list.map(c => {
            const tokens = tokenize(c?.content || '');
            const uniq = new Set(tokens);
            for (const tok of uniq) {
                df.set(tok, (df.get(tok) || 0) + 1);
            }
            return tokens;
        });

        const idf = new Map();
        for (const [term, freq] of df.entries()) {
            idf.set(term, Math.log((docCount + 1) / (freq + 1)) + 1);
        }

        return { docCount, df, idf, chunkTokens };
    }

    _vectorize(tokens, idf) {
        const tf = new Map();
        for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
        const vec = new Map();
        let normSq = 0;
        const len = Math.max(1, tokens.length);
        for (const [term, count] of tf.entries()) {
            const w = (count / len) * (idf.get(term) || 1);
            vec.set(term, w);
            normSq += w * w;
        }
        return { vec, norm: Math.sqrt(normSq) || 1 };
    }

    _cosine(a, b) {
        let dot = 0;
        for (const [term, wa] of a.vec.entries()) {
            const wb = b.vec.get(term);
            if (wb) dot += wa * wb;
        }
        return dot / (a.norm * b.norm);
    }

    async analyzeCorpus() {
        const allChunks = await this.knowledgeEngine.getChunks();
        const allDocs = await this.knowledgeEngine.getDocuments();
        const model = this.buildTfIdfModel(allChunks);
        const topTerms = Array.from(model.df.entries())
            .map(([term, df]) => ({ term, df, idf: Number((model.idf.get(term) || 1).toFixed(3)) }))
            .sort((a, b) => b.df - a.df || b.idf - a.idf)
            .slice(0, 12);
        return {
            documentsCount: allDocs.length,
            chunksCount: allChunks.length,
            vocabularySize: model.df.size,
            topTerms
        };
    }

    /**
     * Recherche hybride : scoring lexical + similarité cosinus TF-IDF
     */
    async search(query, options = {}) {
        if (!query || query.trim() === '') return [];
        
        const allChunks = await this.knowledgeEngine.getChunks();
        const allDocs = await this.knowledgeEngine.getDocuments();
        
        // Normalisation de la query (mots-clés)
        const rawKeywords = TextNormalizer.normalize(query).toLowerCase().split(' ').filter(w => w.length > 2);
        const queryTokens = tokenize(query);
        const keywords = rawKeywords.length > 0 ? rawKeywords : queryTokens;
        if (keywords.length === 0) return [];

        const model = this.buildTfIdfModel(allChunks);
        const queryVec = this._vectorize(queryTokens.length > 0 ? queryTokens : keywords, model.idf);
        const results = [];
        
        for (let idx = 0; idx < allChunks.length; idx++) {
            const chunk = allChunks[idx];
            // Filtrage optionnel
            if (options.subjectId || options.assessmentId || options.projectId || options.taskId || options.category) {
                const doc = allDocs.find(d => d.id === chunk.documentId);
                if (!doc) continue;
                if (options.category && doc.metadata?.category !== options.category) continue;
                if (options.subjectId || options.assessmentId || options.projectId || options.taskId) {
                    if (!doc.linkedTo) continue;
                    if (options.subjectId && doc.linkedTo.subjectId !== options.subjectId) continue;
                    if (options.assessmentId && doc.linkedTo.assessmentId !== options.assessmentId) continue;
                    if (options.projectId && doc.linkedTo.projectId !== options.projectId) continue;
                    if (options.taskId && doc.linkedTo.taskId !== options.taskId) continue;
                }
            }

            // 1. Scoring Lexical (Term Frequency basique)
            const text = chunk.content.toLowerCase();
            let lexicalScore = 0;
            const matchedTerms = [];
            
            for (const kw of keywords) {
                const regex = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
                const matches = text.match(regex);
                if (matches) {
                    lexicalScore += matches.length;
                    matchedTerms.push(kw);
                }
            }

            // 2. Similarité Cosinus TF-IDF (Machine Learning vectoriel)
            const chunkVec = this._vectorize(model.chunkTokens[idx] || [], model.idf);
            const cosineSim = this._cosine(queryVec, chunkVec);

            const combinedScore = Number((lexicalScore + cosineSim * 5).toFixed(4));
            if (lexicalScore > 0 || cosineSim > 0.05) {
                results.push({
                    chunk,
                    score: combinedScore,
                    lexicalScore,
                    cosineSimilarity: Number(cosineSim.toFixed(3)),
                    matchedTerms: Array.from(new Set(matchedTerms))
                });
            }
        }
        
        // Tri Déterministe: par score combiné, puis par documentId, puis par index
        results.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            if (a.chunk.documentId !== b.chunk.documentId) return a.chunk.documentId.localeCompare(b.chunk.documentId);
            return a.chunk.index - b.chunk.index;
        });
        
        return results;
    }

    /**
     * Construit un contexte borné pour éviter l'explosion de tokens (maxChunks, maxCharacters)
     */
    async getRelevantContext(query, options = {}) {
        const maxChunks = options.maxChunks || 5;
        const maxCharacters = options.maxCharacters || 4000;
        const searchOptions = {
            subjectId: options.subjectId,
            assessmentId: options.assessmentId,
            projectId: options.projectId,
            taskId: options.taskId
        };
        
        const searchResults = await this.search(query, searchOptions);
        
        const boundedChunks = [];
        let totalChars = 0;
        
        for (const res of searchResults) {
            if (boundedChunks.length >= maxChunks) break;
            if (totalChars + res.chunk.content.length > maxCharacters) break;
            
            boundedChunks.push(res.chunk);
            totalChars += res.chunk.content.length;
        }
        
        return boundedChunks;
    }
}
