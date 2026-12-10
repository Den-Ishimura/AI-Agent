function decodeHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(parseInt(code, 16)));
}

function htmlToText(html) {
  return decodeHtmlEntities(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/\\\[\s*([\s\S]*?)\s*\\\]/g, ' $1 ')
    .replace(/\\\(\s*([\s\S]*?)\s*\\\)/g, ' $1 ')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1 / $2)')
    .replace(/\\cdot\b/g, '*')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToCode(html) {
  return decodeHtmlEntities(String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getAnchoredSection(html, sourceUrl) {
  let fragment;
  try {
    fragment = decodeURIComponent(new URL(sourceUrl).hash.slice(1));
  } catch {
    return html;
  }
  if (!fragment) return html;

  const headings = Array.from(html.matchAll(/<h([1-6])\b([^>]*)>[\s\S]*?<\/h\1>/gi));
  const targetIndex = headings.findIndex(heading => {
    const id = heading[2].match(/\bid=["']([^"']+)["']/i);
    return id && id[1] === fragment;
  });
  if (targetIndex < 0) return html;

  const target = headings[targetIndex];
  const level = Number(target[1]);
  const endHeading = headings.slice(targetIndex + 1).find(heading => Number(heading[1]) <= level);
  return html.slice(target.index, endHeading ? endHeading.index : html.length);
}

function extractTables(html) {
  const tables = [];
  for (const tableMatch of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows = [];
    for (const rowMatch of tableMatch[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = Array.from(rowMatch[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi))
        .map(cell => htmlToText(cell[1]).replace(/\|/g, '\\|'));
      if (cells.some(Boolean)) rows.push(cells);
    }
    if (rows.length > 1) tables.push(rows);
  }
  return tables;
}

function extractCodeExamples(html) {
  return Array.from(html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi))
    .map(match => htmlToCode(match[1]))
    .filter(Boolean)
    .slice(0, 6);
}

function extractWebPage(html, sourceUrl) {
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const contentHtml = getAnchoredSection((articleMatch || mainMatch || bodyMatch || [null, html])[1], sourceUrl);
  const tables = extractTables(contentHtml);
  const codeExamples = extractCodeExamples(contentHtml);
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? htmlToText(titleMatch[1]) : '';
  const referenceCandidates = [];
  const seenReferences = new Set();
  const linkPattern = /<a\b([^>]*?)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;
  let linkMatch;
  while ((linkMatch = linkPattern.exec(contentHtml))) {
    const attributes = linkMatch[1] + ' ' + linkMatch[3];
    if (/\brel=["'][^"']*\bedit\b/i.test(attributes)) continue;
    const label = htmlToText(linkMatch[4]);
    if (!label || label.length > 120 || /^(mode|variable|type|cli example|advanced|default)$/i.test(label)) continue;
    let url;
    try {
      url = new URL(linkMatch[2], sourceUrl).href;
    } catch {
      continue;
    }
    if (!/^https?:/.test(url) || url.split('#')[0] === sourceUrl.split('#')[0] || seenReferences.has(url)) continue;
    seenReferences.add(url);
    const relevance = /junction|jerk|corner|calibrat|visual|motion|firmware|pressure|shaping/i.test(label) ? 1 : 0;
    referenceCandidates.push({ label, url, relevance });
  }
  const references = referenceCandidates
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 12)
    .map(({ label, url }) => ({ label, url }));

  const illustrations = [];
  const seenIllustrations = new Set();
  const imagePattern = /<img\b([^>]*?)>/gi;
  let imageMatch;
  while ((imageMatch = imagePattern.exec(contentHtml)) && illustrations.length < 6) {
    const srcMatch = imageMatch[1].match(/\b(?:src|data-src|data-original)=["']([^"']+)["']/i) ||
      imageMatch[1].match(/\bsrcset=["']([^"']+)["']/i);
    if (!srcMatch) continue;
    const imageSource = srcMatch[1].split(',')[0].trim().split(/\s+/)[0];
    const altMatch = imageMatch[1].match(/\balt=["']([^"']*)["']/i);
    if (/\b(?:logo|icon|button|banner|avatar|sprite)\b/i.test(srcMatch[1] + ' ' + (altMatch ? altMatch[1] : ''))) continue;
    let url;
    try {
      url = new URL(imageSource, sourceUrl).href;
    } catch {
      continue;
    }
    if (!/^https?:/.test(url) || seenIllustrations.has(url)) continue;
    seenIllustrations.add(url);
    illustrations.push({ description: altMatch ? htmlToText(altMatch[1]) : '', url });
  }

  const text = htmlToText(contentHtml
    .replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' '));
  return { title, text, references, illustrations, tables, codeExamples };
}

function getUrlToRead(message) {
  const match = String(message || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  const rawUrl = match[0].replace(/[),.!?;]+$/, '');
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const request = String(message).replace(match[0], '').trim();
  if (request && !/\b(read|summari[sz]e|explain|break\s*down|tell\s+me\s+about|what\s+(?:is|does|do)|describe|teach\s+me)\b/i.test(request)) {
    return null;
  }
  return url.href;
}

function getIllustrationReference(pageResult) {
  const candidates = Array.from(String(pageResult || '').matchAll(/^- (.+?): (https?:\/\/\S+)$/gm))
    .map((match, index) => {
      const label = match[1];
      const priority = /visualiz|diagram|illustrat|image/i.test(label)
        ? 2
        : /junction|jerk|corner|calibrat/i.test(label)
          ? 1
          : 0;
      return { label, url: match[2], priority, index };
    })
    .filter(candidate => candidate.priority > 0)
    .sort((a, b) => b.priority - a.priority || a.index - b.index);
  return candidates.length ? candidates[0].url : null;
}

function compactLinkReadHistory(history) {
  const context = [];
  for (const message of Array.isArray(history) ? history : []) {
    if (!message || !['user', 'assistant'].includes(message.role)) continue;
    let content = String(message.content || '');
    if (message.role === 'user' && /^\s*Result of\b/i.test(content)) continue;
    if (message.role === 'assistant') {
      try {
        const parsed = JSON.parse(content);
        if (typeof parsed.final !== 'string') continue;
        content = parsed.final;
      } catch {
        if (/^\s*\{/.test(content)) continue;
      }
    }
    if (content.trim()) context.push({ role: message.role, content });
  }
  const recent = context.slice(-5);
  return recent.map((message, index) => ({
    role: message.role,
    content: message.content.slice(index === recent.length - 1 && message.role === 'user' ? -1200 : -350)
  }));
}

function removeUnverifiedUrls(answer, verifiedUrls) {
  const allowed = verifiedUrls instanceof Set ? verifiedUrls : new Set(verifiedUrls || []);
  return String(answer || '').replace(/https?:\/\/[^\s<>"'()]+/gi, rawUrl => {
    const punctuation = rawUrl.match(/[.,!?;]+$/);
    const url = punctuation ? rawUrl.slice(0, -punctuation[0].length) : rawUrl;
    let verified = false;
    try {
      verified = allowed.has(new URL(url).href);
    } catch {}
    return (verified ? url : '[unverified link omitted]') + (punctuation ? punctuation[0] : '');
  });
}

function getFetchedImages(results) {
  const images = [];
  const seen = new Set();
  for (const result of Array.isArray(results) ? results : [results]) {
    const section = String(result || '').split(/Images found in the article:\s*/i)[1];
    if (!section) continue;
    for (const match of section.split(/\r?\n/)) {
      const image = match.match(/^\s*-\s*(.+?):\s*(https?:\/\/\S+)\s*$/);
      if (!image) continue;
      const url = image[2].replace(/[),.!?;]+$/, '');
      if (seen.has(url)) continue;
      seen.add(url);
      images.push({ description: image[1], url });
    }
  }
  return images;
}

function hasSpecificPrinterModel(text) {
  return /\b(?:ender\s*[- ]?3(?:\s*(?:v\d+(?:\s*(?:se|ke|plus))?|pro|v2|s1|neo|max))?|bambu\s*lab\s*(?:a\d+(?:\s*mini)?|p\d+[a-z0-9+]*|x\d+[a-z0-9+]*|h\d+[a-z0-9+]*)|prusa\s*(?:mk\d+[a-z0-9 ]*|mini\+?|xl|core\s*one)|creality\s*k\d+[a-z0-9+]*|anycubic\s*kobra\s*\w+|elegoo\s*neptune\s*\d+[a-z0-9 ]*|qidi\s*(?:q\d+|plus\d*|x[- ]?\w+))\b/i.test(String(text || ''));
}

function closeIncompleteCodeFences(answer) {
  const lines = String(answer || '').split(/\r?\n/);
  let open = false;
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s*```/.test(lines[index])) {
      open = !open;
      continue;
    }
    if (open && (/^\s*#{1,6}\s/.test(lines[index]) || /^\s*References\s*:/i.test(lines[index]))) {
      lines.splice(index, 0, '```');
      open = false;
      index += 1;
    }
  }
  if (open) lines.push('```');
  return lines.join('\n');
}

function completeLinkReadAnswer(answer, sourceUrl, hasImage, images, askPrinter) {
  let text = closeIncompleteCodeFences(String(answer || '').trim());
  const fetchedImages = Array.isArray(images) ? images : [];
  text = text.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)(?:\s+["'][^)]*["'])?\)/gi, (markdown, description, url) => {
    const image = fetchedImages.find(item => item && item.url === url);
    const alt = description.trim() || (image && image.description) || 'Illustration from the referenced page';
    return '![' + alt + '](' + url + ')';
  });
  if (!text.includes('](' + sourceUrl + ')')) {
    const sourceReference = '- [Requested page](' + sourceUrl + ')';
    text += /^\s*#{0,6}\s*references\b/im.test(text)
      ? '\n' + sourceReference
      : '\n\n## References\n' + sourceReference;
  }
  if (!hasImage && !/\bno relevant (?:image|illustration)\b/i.test(text)) {
    text += '\n\nNo relevant image was found in the fetched pages.';
  }
  const imagesToShow = fetchedImages.slice(0, 3)
    .filter(image => image && image.url && !text.includes('](' + image.url + ')'));
  if (imagesToShow.length) {
    text += '\n\n## Images from the pages\n' + imagesToShow.map(image =>
      '![' + (image.description || 'Illustration from the referenced page') + '](' + image.url + ')'
    ).join('\n\n');
  }
  if (askPrinter && !/(?:which|what).{0,30}(?:printer|model)|exact (?:printer|model)/i.test(text)) {
    text += '\n\n## To tailor this to your printer\nWhich exact printer model and firmware are you using? For example, an Ender-3 V3 SE, another Ender-3 model, or a Bambu Lab model. Supported settings and commands can vary by printer and firmware.';
  }
  return text;
}

function formatWebPageResult(page, sourceUrl, maxText) {
  const sections = [
    page.title ? 'Page title: ' + page.title : '',
    'Source URL: ' + sourceUrl,
    'Page content:\n' + page.text.slice(0, maxText),
    page.tables && page.tables.length
      ? 'Tables from the page:\n' + page.tables.map((rows, index) =>
        'Table ' + (index + 1) + ':\n' + rows.map(row => '| ' + row.join(' | ') + ' |').join('\n')
      ).join('\n\n')
      : '',
    page.codeExamples && page.codeExamples.length
      ? 'Code examples from the page:\n' + page.codeExamples.map((code, index) =>
        'Example ' + (index + 1) + ':\n```\n' + code.slice(0, 1800) + '\n```'
      ).join('\n\n')
      : '',
    page.references.length
      ? 'References linked from the page:\n' + page.references.map(item => '- ' + item.label + ': ' + item.url).join('\n')
      : 'References linked from the page: none found.',
    page.illustrations.length
      ? 'Images found in the article:\n' + page.illustrations.map(item => '- ' + (item.description || 'No description provided') + ': ' + item.url).join('\n')
      : 'Images found in the article: none found.'
  ].filter(Boolean);
  return sections.join('\n\n').slice(0, 15000);
}

module.exports = {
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
};
