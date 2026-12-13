// generateTokenList.cjs
// Run: node generateTokenList.cjs
const fs = require('fs');

const SECTIONS = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z'];
const COUNT = 20;

function generate(section, count) {
  const used = new Set();
  while (used.size < count) {
    used.add(Math.floor(Math.random() * 9000) + 1000);
  }
  const arr = [...used].map(n => `${section}-${n}`);
  // Fisher-Yates shuffle
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const all = {};
SECTIONS.forEach(s => { all[s] = generate(s, COUNT); });

// Write CSV
let csv = 'Section,Position,Token\n';
SECTIONS.forEach(s => {
  all[s].forEach((t, i) => { csv += `${s},${i+1},${t}\n`; });
});
fs.writeFileSync('AISSA_Tokens_2026.csv', csv);
console.log('CSV written: AISSA_Tokens_2026.csv');

// Write TS constant
let ts = `// AUTO-GENERATED — DO NOT EDIT. 20 tokens per section, A-J.\nexport const TOKEN_POOL: Record<string, string[]> = `;
ts += JSON.stringify(all, null, 2) + ';\n';
fs.writeFileSync('src/lib/tokenList.ts', ts);
console.log('tokenList.ts written');

// Print summary
console.log('\nToken Summary:');
SECTIONS.forEach(s => { console.log(`  ${s}: ${all[s].join(', ')}`); });
