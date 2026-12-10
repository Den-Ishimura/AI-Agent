function parseJsonObject(content) {
  try {
    const parsed = JSON.parse(content);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isInternalUserMessage(content) {
  return /^\s*(?:result of [\w-]+:|reply with ONLY one JSON object:|the exact requested page has already been fetched\.|you already fetched the requested page and one related reference\.|only use an exact related reference URL listed|the user only asked to open the site, not to search or click\.|that action was already done\. move on:)/i.test(content);
}

function normalizeChatHistory(messages) {
  if (!Array.isArray(messages)) throw new TypeError('Chat history must be an array.');
  const normalized = [];

  for (const message of messages) {
    if (!message || typeof message !== 'object' || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string') continue;
    if (message.role === 'user' && isInternalUserMessage(message.content)) continue;

    let content = message.content;
    if (message.role === 'assistant') {
      const parsed = parseJsonObject(content.trim());
      if (parsed && typeof parsed.final === 'string') {
        content = parsed.final;
      } else if (parsed && typeof parsed.tool === 'string' &&
          parsed.args && typeof parsed.args === 'object' && !Array.isArray(parsed.args)) {
        continue;
      } else if (!parsed && /^\s*\{[\s\S]*"(?:final|tool)"\s*:/.test(content)) {
        continue;
      }
    }

    normalized.push({ ...message, content });
  }

  return normalized;
}

module.exports = { normalizeChatHistory };
