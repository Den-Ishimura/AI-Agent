const fs = require('fs');
const path = require('path');
const { app: electronApp, ipcMain: ipc } = require('electron');
const { normalizeChatHistory } = require('./chat-history');

// Chat history storage: one JSON file in the app's data folder.
// Resolve the path lazily: app.getPath('userData') is undefined until Electron is ready,
// and this module is required at the very top of main.js (before app is ready).
function getPaths() {
  const dataDir = electronApp.getPath('userData');
  return { dataDir, historyFile: path.join(dataDir, 'chats.json') };
}

function readChats() {
  try {
    return JSON.parse(fs.readFileSync(getPaths().historyFile, 'utf8'));
  } catch {
    return [];
  }
}

function writeChats(chats) {
  const { dataDir, historyFile } = getPaths();
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(historyFile, JSON.stringify(chats, null, 2), 'utf8');
}

ipc.handle('chats:list', () => {
  // Return newest first, without the full message bodies (keeps the sidebar light)
  return readChats()
    .map(c => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
});

ipc.handle('chats:get', (_e, id) => {
  const chat = readChats().find(c => c.id === id);
  return chat ? { ...chat, messages: normalizeChatHistory(chat.messages) } : null;
});

ipc.handle('chats:save', (_e, chat) => {
  const chats = readChats();
  const idx = chats.findIndex(c => c.id === chat.id);
  const record = {
    id: chat.id,
    title: chat.title,
    messages: normalizeChatHistory(chat.messages),
    updatedAt: Date.now()
  };
  if (idx >= 0) chats[idx] = record; else chats.push(record);
  writeChats(chats);
  return record.updatedAt;
});

ipc.handle('chats:delete', (_e, id) => {
  writeChats(readChats().filter(c => c.id !== id));
  return true;
});

module.exports = { readChats };
