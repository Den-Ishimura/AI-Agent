const fs = require('fs');
const src = fs.readFileSync('src/renderer.js', 'utf8');
const start = src.indexOf('function locateScript(');
let i = src.indexOf('{', start), depth = 0, end = -1;
for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
const locateScript = new Function('JSON', src.slice(start, end) + '\nreturn locateScript;')(JSON);

// The page contents are INDEPENDENT of what the user types. This models "whatever is on the page".
const PAGE = [
  'Den Ishimura',
  'The Spectre remastered cover by Den Ishimura 石村伝',
  'The Knights Escape - Peaceful Nature Ambience',
  'Relaxing Piano - Peaceful Nature Ambience 2',
  'Lo-fi Hip Hop 24/7 Study Beat'
];
let els = [];
function buildPage() {
  els = PAGE.map(text => {
    const e = {
      tag: 'a', innerText: text, value: '', title: '',
      getClientRects: () => [{}], getAttribute: () => null,
      matches: s => s === 'a, button, input, textarea, [role=button], [role=link], [onclick], [aria-label]',
      closest: () => e, scrollIntoView() { },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
      click() { e.clicked = true; }, isConnected: true, shadowRoot: null, querySelectorAll: () => []
    };
    return e;
  });
  global.document = { readyState: 'complete', querySelector: () => null, querySelectorAll: () => els };
  global.getComputedStyle = () => ({ visibility: 'visible', display: 'block' });
  global.window = global;
}

async function run(userPhrase) {
  buildPage();
  const script = locateScript(userPhrase, true);
  const out = await new Function('document', 'getComputedStyle', 'String', `return (${script})`)(document, getComputedStyle, String);
  const clicked = els.find(e => e.clicked);
  return { out, clicked: clicked ? clicked.innerText : (out && out.error ? 'NOT FOUND' : 'none') };
}

(async () => {
  // These are examples of things a user might TYPE. Nothing here is hardcoded in the app.
  const userTyped = [
    'Peaceful Nature Ambience',
    'peaceful',
    'The Knights Escape',
    'knight',
    'Spectre',
    'den ishimura',
    'nonexistent thing'
  ];
  console.log('Page contains:');
  PAGE.forEach((t, n) => console.log('  ' + (n + 1) + '. ' + t));
  console.log('\nUser typed  ->  Element clicked (closest match):');
  for (const t of userTyped) {
    const { clicked } = await run(t);
    console.log('  ' + JSON.stringify(t).padEnd(32) + '-> ' + JSON.stringify(clicked));
  }
})();
