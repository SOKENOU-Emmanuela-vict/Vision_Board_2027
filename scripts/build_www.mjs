import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'www');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const item of ['index.html', 'manifest.webmanifest', 'sw.js', 'src']) {
  const srcPath = path.join(ROOT, item);
  if (fs.existsSync(srcPath)) {
    fs.cpSync(srcPath, path.join(OUT, item), { recursive: true });
  }
}
console.log('✅ www construit pour Vision Board 2027');
