import fs from 'fs';
import { GeminiProvider } from '../src/ai/GeminiProvider.js';

async function run() {
    const key = fs.readFileSync('api_key.txt', 'utf8').trim();
    const provider = new GeminiProvider(key);
    provider.usesStudioOnly = true;
    provider.primaryModel = 'gemini-3.6-flash';

    const userText = 'moyenne mais je dois maîtriser le cours faut pas alller en rattrapage';
    const prompt = `Tu es le Coach d'un étudiant. Tu viens de lui demander son humeur.
L'étudiant te répond : "${userText}".
Son humeur globale est moyenne, mais il exprime un objectif fort et une inquiétude concrète.
Réponds-lui en 2 courtes phrases bienveillantes :
1. Une phrase empathique et encourageante qui rebondit directement sur ce qu'il vient de te confier (le cours à maîtriser pour assurer ses examens et éviter les rattrapages).
2. Puis enchaîne naturellement sur la question suivante du bilan : "Et côté énergie, comment te sens-tu aujourd'hui (haute, moyenne, basse) ?"`;

    const reply = await provider.generate(prompt);
    console.log('=== REPONSE GEMINI PERSONNALISEE ===');
    console.log(reply);
}
run();
