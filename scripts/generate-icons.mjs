import fs from 'node:fs';
import path from 'node:path';
import * as si from 'simple-icons';

const outDir = path.resolve('assets', 'logos');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const iconSpecs = [
  ['github.svg', si.siGithub],
  ['instagram.svg', si.siInstagram],
  ['whatsapp.svg', si.siWhatsapp],
  ['c.svg', si.siC],
  ['python.svg', si.siPython],
  ['html5.svg', si.siHtml5],
];

for (const [filename, icon] of iconSpecs) {
  if (!icon || !icon.path) {
    throw new Error(`Missing simple-icons export for ${filename}`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#f7f4f1" aria-hidden="true"><path d="${icon.path}"/></svg>\n`;
  fs.writeFileSync(path.join(outDir, filename), svg, 'utf8');
}

// LinkedIn and standard Mail icons
const linkedinSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#f7f4f1" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z"/></svg>\n`;
const mailSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#f7f4f1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>\n`;

fs.writeFileSync(path.join(outDir, 'linkedin.svg'), linkedinSvg, 'utf8');
fs.writeFileSync(path.join(outDir, 'mail.svg'), mailSvg, 'utf8');

console.log(`Generated ${iconSpecs.length + 2} SVG icons in ${outDir}`);
