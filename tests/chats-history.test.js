const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-agent-chats-'));
const handlers = new Map();
const electron = {
  app: { getPath: () => dataDir },
  ipcMain: { handle: (name, handler) => handlers.set(name, handler) }
};
const chatsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'chats.js'), 'utf8');

vm.runInNewContext(chatsSource, {
  require: name => {
    if (name === 'electron') return electron;
    if (name === './chat-history') return require('../src/chat-history');
    return require(name);
  },
  module: { exports: {} }
});

test.after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('chat IPC handlers clean legacy history when loading and saving', () => {
  const historyFile = path.join(dataDir, 'chats.json');
  fs.writeFileSync(historyFile, JSON.stringify([{
    id: 'legacy',
    title: 'Legacy chat',
    messages: [
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: '{"final":"Hi!"}' },
      { role: 'assistant', content: '{"tool":"read_file","args":{"path":"secret.txt"}}' },
      { role: 'user', content: 'Result of read_file: private contents' }
    ]
  }]));

  const loaded = handlers.get('chats:get')({}, 'legacy');
  assert.equal(JSON.stringify(loaded.messages), JSON.stringify([
    { role: 'user', content: 'hello' },
    { role: 'assistant', content: 'Hi!' }
  ]));

  handlers.get('chats:save')({}, {
    id: 'new',
    title: 'New chat',
    messages: [
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: '{"final":"Saved answer"}' }
    ]
  });
  const saved = JSON.parse(fs.readFileSync(historyFile, 'utf8')).find(chat => chat.id === 'new');
  assert.deepEqual(saved.messages, [
    { role: 'user', content: 'hello' },
    { role: 'assistant', content: 'Saved answer' }
  ]);
});
