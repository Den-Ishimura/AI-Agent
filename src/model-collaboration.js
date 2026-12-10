function shouldUseCollaboration(text, documentText = '', hasImages = false) {
  const prompt = typeof text === 'string' ? text.trim() : '';
  if (!prompt) return false;

  if (/\b(?:complex|heavy|deep dive|in[- ]depth|comprehensive|thorough|step[- ]by[- ]step|multi[- ]step|second opinion|cross[- ]check|(?:use|run|ask)\s+both|both(?:\s+\w+){0,2}\s+(?:models?|ais?))\b/i.test(prompt)) {
    return true;
  }

  const wordCount = prompt.split(/\s+/).length;
  if (wordCount >= 50) return true;

  const complexTask = /\b(?:analy[sz]e|compare|design|plan|implement|debug|review|research|evaluate|refactor|troubleshoot|architect|summari[sz]e)\b/i.test(prompt);
  if (complexTask && (wordCount >= 18 || (hasImages && wordCount >= 4))) return true;

  return typeof documentText === 'string' &&
    documentText.length >= 2000 &&
    /\b(?:edit|rewrite|revise|review|summari[sz]e|improve|update|analy[sz]e)\b/i.test(prompt);
}

module.exports = { shouldUseCollaboration };
