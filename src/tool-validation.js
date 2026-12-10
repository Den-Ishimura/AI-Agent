function normalizeToolAction(action, enabledToolNames) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return null;
  if (typeof action.tool !== 'string' || !enabledToolNames.has(action.tool)) return null;
  if (!action.args || typeof action.args !== 'object' || Array.isArray(action.args)) return null;
  return { name: action.tool, args: action.args };
}

module.exports = { normalizeToolAction };
