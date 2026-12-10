const fs = require('fs');
const src = fs.readFileSync('src/renderer.js', 'utf8');
const start = src.indexOf('function locateScript(');
let i = src.indexOf('{', start), depth = 0, end = -1;
for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } } }
const fnSrc = src.slice(start, end);
const locateScript = new Function('JSON', fnSrc + '\nreturn locateScript;')(JSON);

// Stub a minimal document / element with the real YouTube labels.
const els = [];
function el(text) {
  const e = {
    tag: 'a', innerText: text, value: '', title: '',
    getClientRects: () => [{}],
    getAttribute: () => null,
    matches: s => s === 'a, button, input, textarea, [role=button], [role=link], [onclick], [aria-label]',
    closest: () => e,
    scrollIntoView() { }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    click() { e.clicked = true; }, isConnected: true, shadowRoot: null, querySelectorAll: () => []
  };
  els.push(e); return e;
}
el('The Spectre remastered cover by Den Ishimura 石村伝');
el('The Knight’s Escape — Peaceful Nature Ambience');

global.document = { readyState: 'complete', querySelector: () => null, querySelectorAll: () => els };
global.getComputedStyle = () => ({ visibility: 'visible', display: 'block' });
global.window = global;

(async () => {
  for (const t of ['The Spectre remastered cover by Den Ishimura', 'The Knight’s Escape', 'den ishimura']) {
    els.forEach(e => e.clicked = false);
    const script = locateScript(t, true);
    // Show what the generated script uses for norm() and label(), by injecting a probe
    const probe = script.replace("if (!el) return { error: 'Element not found: ' + t };",
      "if (!el) return { error: 'NOTFOUND', dbg: { want, sample: __deepQueryAll(document).filter(n=>n.matches && n.matches('a, button, input, textarea, [role=button], [role=link], [onclick], [aria-label]')).map(n=>label(n)) } };");
    const out = await new Function('document', 'getComputedStyle', 'String', `return (${probe})`)(document, getComputedStyle, String);
    console.log(JSON.stringify(t));
    console.log('  ->', JSON.stringify(out));
  }
})();
