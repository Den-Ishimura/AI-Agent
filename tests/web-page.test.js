const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractWebPage,
  getUrlToRead,
  getIllustrationReference,
  compactLinkReadHistory,
  removeUnverifiedUrls,
  completeLinkReadAnswer,
  formatWebPageResult,
  getFetchedImages,
  hasSpecificPrinterModel,
  closeIncompleteCodeFences
} = require('../src/web-page');

test('recognizes explicit page-reading requests and bare URLs', () => {
  const url = 'https://www.orcaslicer.com/wiki/print_settings/speed/speed_settings_jerk_xy#junction-deviation';
  assert.equal(getUrlToRead('Can you read this for me? ' + url), url);
  assert.equal(getUrlToRead(url), url);
  assert.equal(getUrlToRead('Explain this page: ' + url), url);
  assert.equal(getUrlToRead('Open this page: ' + url), null);
});

test('extracts article text, useful links, and images from the page body', () => {
  const html = [
    '<html><head><title>Printer &amp; Settings</title></head>',
    '<body><nav>Ignore navigation</nav><article>',
    '<h1>Jerk XY</h1><p>Jerk controls a speed change.</p>',
    '<a href="related.html">Related guide</a>',
    '<img src="../img/forum-button-strip.png" alt="RepRap forum logo">',
    '<img src="../img/corner.png" alt="Corner example">',
    '<script>Ignore hidden code</script></article></body></html>'
  ].join('');
  const page = extractWebPage(html, 'https://example.com/wiki/page.html');

  assert.equal(page.title, 'Printer & Settings');
  assert.match(page.text, /Jerk XY/);
  assert.match(page.text, /Jerk controls a speed change/);
  assert.doesNotMatch(page.text, /Ignore navigation|Ignore hidden code/);
  assert.deepEqual(page.references, [{
    label: 'Related guide',
    url: 'https://example.com/wiki/related.html'
  }]);
  assert.deepEqual(page.illustrations, [{
    description: 'Corner example',
    url: 'https://example.com/img/corner.png'
  }]);
});

test('limits anchored links to the requested heading section', () => {
  const html = [
    '<article><h2 id="cornering">Cornering</h2><p>Overview of cornering.</p>',
    '<h3 id="junction-deviation">Junction Deviation</h3>',
    '<p>Junction Deviation adjusts cornering speed. \\[ JD = 0.4 \\cdot \\frac{\\text{Jerk}^2}{\\text{Accel.}} \\]</p>',
    '<a href="jd-visualized.html">Junction Deviation visualized</a>',
    '<img src="jd-diagram.png" alt="Junction diagram">',
    '<h3 id="classic-jerk">Classic Jerk</h3><p>Classic Jerk is a separate method.</p>',
    '<a href="jerk-guide.html">Jerk guide</a>',
    '<h2 id="defaults">Defaults</h2><p>Default settings are listed here.</p></article>'
  ].join('');
  const page = extractWebPage(html, 'https://example.com/guide#junction-deviation');

  assert.match(page.text, /Junction Deviation adjusts cornering speed/);
  assert.match(page.text, /JD = 0\.4 \* \(Jerk\^2 \/ Accel\.\)/);
  assert.doesNotMatch(page.text, /Overview of cornering|Classic Jerk is a separate method|Default settings/);
  assert.deepEqual(page.references, [{
    label: 'Junction Deviation visualized',
    url: 'https://example.com/jd-visualized.html'
  }]);
  assert.deepEqual(page.illustrations, [{
    description: 'Junction diagram',
    url: 'https://example.com/jd-diagram.png'
  }]);
});

test('preserves source tables, code examples, and lazy-loaded images', () => {
  const html = [
    '<article><h2 id="settings">Settings</h2><p>Configure the printer carefully.</p>',
    '<table><thead><tr><th>Setting</th><th>Purpose</th></tr></thead>',
    '<tbody><tr><td>Frequency X</td><td>Resonance frequency of the X axis</td></tr></tbody></table>',
    '<pre><code>M593 X F37.25 D0.16\nM500</code></pre>',
    '<img data-src="../images/diagram.png" alt="Resonance diagram">',
    '<img srcset="../images/chart.png 1x, ../images/chart@2x.png 2x" alt="Frequency chart">',
    '</article>'
  ].join('');
  const page = extractWebPage(html, 'https://example.com/wiki/page#settings');
  const result = formatWebPageResult(page, 'https://example.com/wiki/page#settings', 5000);

  assert.deepEqual(page.tables, [[
    ['Setting', 'Purpose'],
    ['Frequency X', 'Resonance frequency of the X axis']
  ]]);
  assert.deepEqual(page.codeExamples, ['M593 X F37.25 D0.16\nM500']);
  assert.deepEqual(page.illustrations, [
    { description: 'Resonance diagram', url: 'https://example.com/images/diagram.png' },
    { description: 'Frequency chart', url: 'https://example.com/images/chart.png' }
  ]);
  assert.match(page.text, /Configure the printer carefully/);
  assert.doesNotMatch(page.text, /Resonance frequency of the X axis|M593 X F37/);
  assert.match(result, /Tables from the page:/);
  assert.match(result, /Code examples from the page:[\s\S]*M593 X F37\.25 D0\.16\nM500/);
  assert.match(result, /Images found in the article:[\s\S]*Resonance diagram/);
});

test('keeps relevant references when an article has many generic links first', () => {
  const genericLinks = Array.from({ length: 14 }, (_, index) =>
    `<a href="option-${index}.html">Option ${index}</a>`
  ).join('');
  const html = `<article>${genericLinks}<a href="cornering.html">Cornering Calibration guide</a></article>`;
  const page = extractWebPage(html, 'https://example.com/guide');

  assert.ok(page.references.some(reference => reference.label === 'Cornering Calibration guide'));
});

test('chooses a page-listed visual reference for the no-image fallback', () => {
  const result = [
    'References linked from the page:',
    '- Classic Jerk: https://example.com/classic-jerk',
    '- JD Explained and Visualized: https://example.com/jd-visualized',
    'Images found in the article: none found.'
  ].join('\n');

  assert.equal(getIllustrationReference(result), 'https://example.com/jd-visualized');
  assert.equal(getIllustrationReference('Images found in the article: none found.'), null);
});

test('ignores decorative logos instead of presenting them as article illustrations', () => {
  const page = extractWebPage(
    '<article><img src="/images/logo.png" alt="Site logo"><img src="/images/turn.png" alt="Turn diagram"></article>',
    'https://example.com/guide'
  );
  assert.deepEqual(page.illustrations, [{
    description: 'Turn diagram',
    url: 'https://example.com/images/turn.png'
  }]);
});

test('compacts old webpage tool output from link-reading history', () => {
  const history = [
    { role: 'user', content: 'I use an Ender 3 printer.' },
    { role: 'assistant', content: JSON.stringify({ final: 'Understood.' }) },
    { role: 'assistant', content: JSON.stringify({ tool: 'web_fetch', args: { url: 'https://example.com' } }) },
    { role: 'user', content: 'Result of web_fetch: ' + 'large page content '.repeat(1000) },
    { role: 'user', content: 'Tell me about this page: https://example.com/new' }
  ];
  const compact = compactLinkReadHistory(history);

  assert.equal(compact.length, 3);
  assert.ok(compact.every(message => message.content.length <= 1200));
  assert.ok(compact[0].content.includes('Ender 3'));
  assert.ok(compact[2].content.includes('https://example.com/new'));
  assert.ok(compact.every(message => !message.content.startsWith('Result of')));
});

test('removes citations that were not present in fetched page results', () => {
  const verified = new Set(['https://example.com/guide', 'https://example.com/corner.png']);
  const answer = '[Guide](https://example.com/guide) ![Diagram](https://example.com/corner.png) [Other](https://invented.example/page)';
  const filtered = removeUnverifiedUrls(answer, verified);

  assert.match(filtered, /https:\/\/example\.com\/guide/);
  assert.match(filtered, /https:\/\/example\.com\/corner\.png/);
  assert.match(filtered, /\[Other\]\(\[unverified link omitted\]\)/);
});

test('ensures link answers cite the requested URL and disclose missing images', () => {
  const sourceUrl = 'https://example.com/guide#topic';
  const completed = completeLinkReadAnswer(
    'Summary.\n\nReferences:\n- [Guide](https://example.com/guide.html#topic)',
    sourceUrl,
    false
  );

  assert.ok(completed.includes(sourceUrl));
  assert.match(completed, /No relevant image was found in the fetched pages/);
  assert.equal((completed.match(/No relevant image was found/g) || []).length, 1);
  assert.doesNotMatch(completeLinkReadAnswer('Summary.', sourceUrl, true), /No relevant image/);
});

test('adds fetched illustrations and asks for an unknown printer model', () => {
  const sourceUrl = 'https://example.com/input-shaping';
  const results = [
    'Images found in the article:\n- Main diagram: https://example.com/main.png',
    'Images found in the article:\n- Calibration tower: https://example.com/tower.png\n- Main diagram: https://example.com/main.png'
  ];
  const images = getFetchedImages(results);
  const completed = completeLinkReadAnswer('Input shaping reduces ringing.', sourceUrl, true, images, true);

  assert.deepEqual(images, [
    { description: 'Main diagram', url: 'https://example.com/main.png' },
    { description: 'Calibration tower', url: 'https://example.com/tower.png' }
  ]);
  assert.match(completed, /!\[Main diagram\]\(https:\/\/example\.com\/main\.png\)/);
  assert.match(completed, /!\[Calibration tower\]\(https:\/\/example\.com\/tower\.png\)/);
  assert.match(completed, /Which exact printer model and firmware are you using/);
  const labeledImage = completeLinkReadAnswer(
    '![](https://example.com/main.png)',
    sourceUrl,
    true,
    images,
    false
  );
  assert.match(labeledImage, /!\[Main diagram\]\(https:\/\/example\.com\/main\.png\)/);
  assert.equal((labeledImage.match(/https:\/\/example\.com\/main\.png/g) || []).length, 1);
  const titledImage = completeLinkReadAnswer(
    '![PreciseZOff](https://example.com/main.png "Precise Z Height Off")',
    sourceUrl,
    true,
    images,
    false
  );
  assert.match(titledImage, /!\[PreciseZOff\]\(https:\/\/example\.com\/main\.png\)/);
  assert.doesNotMatch(titledImage, /Precise Z Height Off/);
  assert.equal((titledImage.match(/https:\/\/example\.com\/main\.png/g) || []).length, 1);
  assert.equal(hasSpecificPrinterModel('I use an Ender-3 V3 SE.'), true);
  assert.equal(hasSpecificPrinterModel('I have a Bambu Lab A1.'), true);
  assert.equal(hasSpecificPrinterModel('I have a Bambu Lab printer.'), false);
  assert.doesNotMatch(
    completeLinkReadAnswer('For which printer model do you need help?', sourceUrl, true, [], true),
    /To tailor this to your printer/
  );
  assert.doesNotMatch(
    completeLinkReadAnswer('Input shaping reduces ringing.', sourceUrl, true, [], false),
    /To tailor this to your printer/
  );
});

test('closes incomplete model code blocks before references', () => {
  const completed = closeIncompleteCodeFences(
    'Example:\n```gcode\nM593 X F37.25\n## References\n- [Guide](https://example.com/guide)'
  );
  assert.match(completed, /M593 X F37\.25\n```\n## References/);
  assert.equal((completed.match(/^```/gm) || []).length, 2);
});
