const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeToolAction } = require('../src/tool-validation');

const enabledTools = new Set(['list_directory', 'read_file']);

test('accepts only a named enabled tool with object arguments', () => {
  assert.deepEqual(
    normalizeToolAction({ tool: 'list_directory', args: { path: 'Reports' } }, enabledTools),
    { name: 'list_directory', args: { path: 'Reports' } }
  );
  assert.equal(normalizeToolAction({ tool: 'delete_file', args: { path: 'old.txt' } }, enabledTools), null);
  assert.equal(normalizeToolAction({ tool: 'read_file', parameters: { path: 'notes.txt' } }, enabledTools), null);
  assert.equal(normalizeToolAction({ tool: 'read_file', args: [] }, enabledTools), null);
});
