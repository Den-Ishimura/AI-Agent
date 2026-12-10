const { contextBridge, ipcRenderer } = require('electron');

const onLocalServer = process.isMainFrame && window.location.origin === 'http://127.0.0.1:34191';
const onWorkspace = onLocalServer && window.location.pathname.startsWith('/workspace');

if (onLocalServer && window.location.pathname === '/login') {
  contextBridge.exposeInMainWorld('agent', {
    signIn: input => ipcRenderer.invoke('auth:sign-in', input),
    getLastSignIn: () => ipcRenderer.invoke('auth:last'),
    openLocalWorkspace: () => ipcRenderer.invoke('ui:local-workspace')
  });
} else if (onWorkspace || (process.isMainFrame && window.location.protocol === 'file:')) {
  contextBridge.exposeInMainWorld('agent', {
    chat: (history, image, documentText, documentImages, attachmentText, imageMimeType, reasoningEffort) => ipcRenderer.invoke('agent:chat', history, image || null, documentText || '', documentImages || [], attachmentText || '', imageMimeType || 'image/png', reasoningEffort || 'default'),
    cancelChat: () => ipcRenderer.send('agent:cancel'),
    readAttachment: (name, data) => ipcRenderer.invoke('attachment:read', name, data),
    onTool: callback => ipcRenderer.on('agent:tool', (_e, data) => callback(data)),
    onProgress: callback => ipcRenderer.on('agent:progress', (_e, data) => callback(data)),
    onFileChange: callback => ipcRenderer.on('agent:file-change', (_e, data) => callback(data)),
    undoFileChange: id => ipcRenderer.invoke('file-change:undo', id),
    openWindowMenu: name => ipcRenderer.send('window:menu', name),
    openLocalWorkspace: () => ipcRenderer.invoke('ui:local-workspace'),
    openLlamaChat: () => ipcRenderer.invoke('ui:llama-chat'),
    onNewChat: callback => ipcRenderer.on('app:new-chat', () => callback()),
    onOpenLlamaChat: callback => ipcRenderer.on('app:open-llama-chat', () => callback()),
    onOpenLlamaChat: callback => ipcRenderer.on('app:open-llama-chat', () => callback()),
    onOpenUrl: callback => ipcRenderer.on('web:open', (_e, url) => callback(url)),
    onMoveCursor: callback => ipcRenderer.on('web:cursor', (_e, data) => callback(data)),
    onTypeText: callback => ipcRenderer.on('web:type', (_e, data) => callback(data)),
    onHideCursor: callback => ipcRenderer.on('web:hide-cursor', () => callback()),
    onPressKey: callback => ipcRenderer.on('web:key', (_e, data) => callback(data)),
    reportCursor: message => ipcRenderer.send('web:cursor-report', message),
    setApprovalMode: (mode, confirmedFullAccess) => ipcRenderer.invoke('approval:set', mode, confirmedFullAccess),
    listModels: () => ipcRenderer.invoke('models:list'),
    setModel: name => ipcRenderer.invoke('models:set', name),
    setLlamaServerUrl: url => ipcRenderer.invoke('llama-server:set', url),
    getOpenAiKeyStatus: () => ipcRenderer.invoke('openai:key-status'),
    setOpenAiKey: key => ipcRenderer.invoke('openai:key-set', key),
    setOpenAiBaseUrl: url => ipcRenderer.invoke('openai:base-url:set', url),
    verifyOpenAiKey: () => ipcRenderer.invoke('openai:verify'),
    getSession: () => ipcRenderer.invoke('auth:last'),
    searchPrompts: query => ipcRenderer.invoke('prompts:search', query),
    fetchImageFromUrl: url => ipcRenderer.invoke('image:fetch-url', url),
    listChats: () => ipcRenderer.invoke('chats:list'),
    getChat: id => ipcRenderer.invoke('chats:get', id),
    saveChat: chat => ipcRenderer.invoke('chats:save', chat),
    deleteChat: id => ipcRenderer.invoke('chats:delete', id),
    listOutputs: () => ipcRenderer.invoke('documents:list-outputs'),
    openDocument: () => ipcRenderer.invoke('documents:open'),
    openOutput: filePath => ipcRenderer.invoke('documents:open-output', filePath),
    saveDocument: document => ipcRenderer.invoke('documents:save', document),
    openSpreadsheet: () => ipcRenderer.invoke('spreadsheets:open'),
    openSpreadsheetOutput: filePath => ipcRenderer.invoke('spreadsheets:open-output', filePath),
    saveSpreadsheet: spreadsheet => ipcRenderer.invoke('spreadsheets:save', spreadsheet),
    onDocumentEdit: callback => ipcRenderer.on('document:edit', (_e, data) => callback(data)),
    replyDocumentEdit: (id, result) => ipcRenderer.send('document:edit-reply', { id, result }),
    onPageQuery: callback => ipcRenderer.on('page:query', (_e, data) => callback(data)),
    replyPage: (id, result) => ipcRenderer.send('page:reply', { id, result }),
    onClickSearch: callback => ipcRenderer.on('web:click-search', () => callback()),
    validateUrl: url => ipcRenderer.invoke('web:validate', url),
    runSecurityAudit: () => ipcRenderer.invoke('security:audit'),
    startSecurityQuickScan: () => ipcRenderer.invoke('security:quick-scan'),
    listMcpServers: () => ipcRenderer.invoke('mcp:servers:list'),
    addMcpServer: input => ipcRenderer.invoke('mcp:servers:add', input),
    configurePromptsChatMcp: apiKey => ipcRenderer.invoke('mcp:servers:configure-prompts-chat', apiKey),
    clearPromptsChatMcpKey: id => ipcRenderer.invoke('mcp:servers:clear-prompts-chat-key', id),
    connectMcpServer: id => ipcRenderer.invoke('mcp:servers:connect', id),
    disconnectMcpServer: id => ipcRenderer.invoke('mcp:servers:disconnect', id),
    removeMcpServer: id => ipcRenderer.invoke('mcp:servers:remove', id),
    onMcpServersChanged: callback => ipcRenderer.on('mcp:servers:changed', () => callback()),
    signOut: () => ipcRenderer.invoke('auth:sign-out')
  });
} else if (onLocalServer) {
  contextBridge.exposeInMainWorld('agent', {
    openLocalWorkspace: () => ipcRenderer.invoke('ui:local-workspace'),
    signOut: () => ipcRenderer.invoke('auth:sign-out')
  });
}
