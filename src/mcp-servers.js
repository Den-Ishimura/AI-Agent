const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const { EventEmitter } = require('events');
const { Client, StreamableHTTPClientTransport } = require('@modelcontextprotocol/client');
const { StdioClientTransport } = require('@modelcontextprotocol/client/stdio');

const MAX_SERVERS = 20;
const MAX_TOOLS_PER_SERVER = 64;
const MAX_CONNECTED_TOOLS = 128;
const MAX_CONNECTED_TOOL_METADATA_BYTES = 24 * 1024;
const MAX_SCHEMA_BYTES = 16 * 1024;
const MAX_ARGUMENT_BYTES = 6 * 1024;
const MAX_RESULT_LENGTH = 24 * 1024;
const PROMPTS_CHAT_MCP_URL = 'https://prompts.chat/api/mcp';

function validateServerConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Provide an MCP server configuration.');
  }
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const command = typeof input.command === 'string' ? input.command.trim() : '';
  const cwd = typeof input.cwd === 'string' ? input.cwd.trim() : '';
  const args = input.args === undefined ? [] : input.args;

  if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) {
    throw new Error('The server name must be 1–80 characters and contain no control characters.');
  }
  if (!command || command.length > 2048 || command.includes('\0')) {
    throw new Error('Provide a command that is no longer than 2,048 characters.');
  }
  if (cwd.length > 2048 || cwd.includes('\0')) {
    throw new Error('The working directory must be no longer than 2,048 characters.');
  }
  if (!Array.isArray(args) || args.length > 64 || args.some(arg =>
    typeof arg !== 'string' || arg.length > 4096 || arg.includes('\0')
  )) {
    throw new Error('Arguments must be a list of at most 64 strings, each no longer than 4,096 characters.');
  }
  return { name, command, cwd, args: [...args] };
}

function validateTool(tool, serverId) {
  if (!tool || typeof tool.name !== 'string' || !tool.name.trim() || tool.name.length > 128) {
    throw new Error('The MCP server returned a tool with an invalid name.');
  }
  const inputSchema = tool.inputSchema;
  if (!inputSchema || typeof inputSchema !== 'object' || Array.isArray(inputSchema)) {
    throw new Error(`MCP tool "${tool.name}" has no valid input schema.`);
  }
  const schemaJson = JSON.stringify(inputSchema);
  if (Buffer.byteLength(schemaJson, 'utf8') > MAX_SCHEMA_BYTES) {
    throw new Error(`MCP tool "${tool.name}" has an input schema that is too large.`);
  }
  return {
    name: tool.name,
    description: typeof tool.description === 'string' ? tool.description.slice(0, 1000) : '',
    inputSchema,
    actionName: `mcp_${crypto.createHash('sha256').update(`${serverId}\0${tool.name}`).digest('hex').slice(0, 12)}`
  };
}

class McpServerManager extends EventEmitter {
  constructor(filePath, dependencies = {}) {
    super();
    this.filePath = filePath;
    this.Client = dependencies.Client || Client;
    this.StdioClientTransport = dependencies.StdioClientTransport || StdioClientTransport;
    this.StreamableHTTPClientTransport = dependencies.StreamableHTTPClientTransport || StreamableHTTPClientTransport;
    this.safeStorage = dependencies.safeStorage || null;
    this.servers = [];
    this.connections = new Map();
    this.lastErrors = new Map();
    this.loaded = false;
  }

  async load() {
    if (this.loaded) return;
    let content;
    try {
      content = await fs.readFile(this.filePath, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        this.loaded = true;
        return;
      }
      throw error;
    }

    let saved;
    try {
      saved = JSON.parse(content);
    } catch (error) {
      throw new Error(`Could not parse MCP server settings: ${error.message}`);
    }
    if (!Array.isArray(saved) || saved.length > MAX_SERVERS) {
      throw new Error('MCP server settings must contain a list of at most 20 servers.');
    }

    const ids = new Set();
    const names = new Set();
    this.servers = saved.map(item => {
      if (!item || typeof item.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(item.id) || ids.has(item.id)) {
        throw new Error('MCP server settings contain an invalid or duplicate server ID.');
      }
      let config;
      if (item.transport === 'http') {
        if (item.provider !== 'prompts.chat' || item.name !== 'prompts.chat' || item.url !== PROMPTS_CHAT_MCP_URL) {
          throw new Error('MCP settings contain an unsupported remote server.');
        }
        if (item.apiKeyEncrypted !== undefined &&
          (typeof item.apiKeyEncrypted !== 'string' || item.apiKeyEncrypted.length > 8192 || !/^[A-Za-z0-9+/]+={0,2}$/.test(item.apiKeyEncrypted))) {
          throw new Error('MCP settings contain an invalid encrypted prompts.chat API key.');
        }
        config = {
          name: 'prompts.chat',
          provider: 'prompts.chat',
          transport: 'http',
          url: PROMPTS_CHAT_MCP_URL,
          ...(item.apiKeyEncrypted ? { apiKeyEncrypted: item.apiKeyEncrypted } : {})
        };
      } else {
        if (item.transport !== undefined && item.transport !== 'stdio') {
          throw new Error('MCP settings contain an unsupported transport.');
        }
        config = { ...validateServerConfig(item), transport: 'stdio' };
      }
      const key = config.name.toLocaleLowerCase();
      if (names.has(key)) throw new Error(`MCP server name "${config.name}" is duplicated.`);
      ids.add(item.id);
      names.add(key);
      return { id: item.id, ...config };
    });
    this.loaded = true;
  }

  async add(input) {
    await this.load();
    if (this.servers.length >= MAX_SERVERS) throw new Error('You can configure up to 20 MCP servers.');
    const config = validateServerConfig(input);
    if (this.servers.some(server => server.name.toLocaleLowerCase() === config.name.toLocaleLowerCase())) {
      throw new Error('An MCP server with that name already exists.');
    }
    const server = { id: crypto.randomUUID(), transport: 'stdio', ...config };
    this.servers.push(server);
    try {
      await this.persist();
    } catch (error) {
      this.servers.pop();
      throw error;
    }
    this.emit('change');
    return this.list();
  }

  async configurePromptsChat(apiKey) {
    await this.load();
    const key = typeof apiKey === 'string' ? apiKey.trim() : '';
    if (key.length > 4096 || /[\u0000-\u001f]/.test(key)) {
      throw new Error('The prompts.chat API key must be at most 4,096 characters with no control characters.');
    }

    let encryptedKey;
    if (key) {
      if (!this.safeStorage || !this.safeStorage.isEncryptionAvailable()) {
        throw new Error('Secure local storage is unavailable, so the prompts.chat API key was not saved.');
      }
      encryptedKey = this.safeStorage.encryptString(key).toString('base64');
    }

    let server = this.servers.find(item => item.provider === 'prompts.chat');
    const isNew = !server;
    const conflictingServer = this.servers.find(item =>
      item.name.toLocaleLowerCase() === 'prompts.chat' && item.provider !== 'prompts.chat'
    );
    if (conflictingServer) throw new Error('A different MCP server is already using the name "prompts.chat".');
    if (!server) {
      if (this.servers.length >= MAX_SERVERS) throw new Error('You can configure up to 20 MCP servers.');
      server = {
        id: crypto.randomUUID(),
        name: 'prompts.chat',
        provider: 'prompts.chat',
        transport: 'http',
        url: PROMPTS_CHAT_MCP_URL
      };
      this.servers.push(server);
    } else if (encryptedKey && this.connections.has(server.id)) {
      await this.disconnect(server.id);
    }

    const previousKey = server.apiKeyEncrypted;
    if (encryptedKey) server.apiKeyEncrypted = encryptedKey;
    try {
      await this.persist();
    } catch (error) {
      if (previousKey === undefined) delete server.apiKeyEncrypted;
      else server.apiKeyEncrypted = previousKey;
      if (isNew) this.servers.splice(this.servers.indexOf(server), 1);
      throw error;
    }
    this.emit('change');
    return this.list();
  }

  async clearPromptsChatApiKey(id) {
    await this.load();
    const server = this.servers.find(item => item.id === id && item.provider === 'prompts.chat');
    if (!server) throw new Error('The prompts.chat MCP server is not configured.');
    if (!server.apiKeyEncrypted) return this.list();
    await this.disconnect(id);
    const previousKey = server.apiKeyEncrypted;
    delete server.apiKeyEncrypted;
    try {
      await this.persist();
    } catch (error) {
      server.apiKeyEncrypted = previousKey;
      throw error;
    }
    this.emit('change');
    return this.list();
  }

  async remove(id) {
    await this.load();
    const index = this.servers.findIndex(server => server.id === id);
    if (index < 0) throw new Error('That MCP server is no longer configured.');
    if (this.connections.get(id) && this.connections.get(id).state === 'connecting') {
      throw new Error('Wait for the server connection attempt to finish before removing it.');
    }
    await this.disconnect(id);
    const [server] = this.servers.splice(index, 1);
    this.lastErrors.delete(id);
    try {
      await this.persist();
    } catch (error) {
      this.servers.splice(index, 0, server);
      throw error;
    }
    this.emit('change');
    return this.list();
  }

  async list() {
    await this.load();
    return this.servers.map(server => {
      const connection = this.connections.get(server.id);
      return {
        id: server.id,
        name: server.name,
        transport: server.transport || 'stdio',
        provider: server.provider || '',
        url: server.url || '',
        command: server.command,
        cwd: server.cwd,
        argumentCount: (server.args || []).length,
        hasApiKey: Boolean(server.apiKeyEncrypted),
        state: connection ? connection.state : (this.lastErrors.has(server.id) ? 'error' : 'disconnected'),
        toolCount: connection ? connection.tools.length : 0,
        error: this.lastErrors.get(server.id) || ''
      };
    });
  }

  getConnectedTools() {
    return [...this.connections.values()]
      .filter(connection => connection.state === 'connected')
      .flatMap(connection => connection.tools.map(tool => ({
        ...tool,
        serverId: connection.server.id,
        serverName: connection.server.name
      })));
  }

  getToolInfo(actionName) {
    for (const connection of this.connections.values()) {
      const tool = connection.tools.find(candidate => candidate.actionName === actionName);
      if (tool) return { serverName: connection.server.name, toolName: tool.name };
    }
    return null;
  }

  isMcpTool(actionName) {
    return typeof actionName === 'string' && actionName.startsWith('mcp_');
  }

  validateArguments(args) {
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      throw new Error('The MCP tool arguments must be a JSON object.');
    }
    let serialized;
    try {
      serialized = JSON.stringify(args, null, 2);
    } catch (error) {
      throw new Error(`The MCP tool arguments are not valid JSON: ${error.message}`);
    }
    if (Buffer.byteLength(serialized, 'utf8') > MAX_ARGUMENT_BYTES) {
      throw new Error('The MCP tool arguments exceed the 6 KB limit.');
    }
  }

  async connect(id) {
    await this.load();
    const server = this.servers.find(item => item.id === id);
    if (!server) throw new Error('That MCP server is no longer configured.');
    const existing = this.connections.get(id);
    if (existing && existing.state === 'connected') return this.list();
    if (existing && existing.state === 'connecting') throw new Error('This MCP server is already connecting.');

    let transport;
    if (server.transport === 'http' && server.provider === 'prompts.chat') {
      let requestInit = { redirect: 'error' };
      if (server.apiKeyEncrypted) {
        if (!this.safeStorage || !this.safeStorage.isEncryptionAvailable()) {
          throw new Error('Secure local storage is unavailable, so the saved prompts.chat API key could not be read.');
        }
        let apiKey;
        try {
          apiKey = this.safeStorage.decryptString(Buffer.from(server.apiKeyEncrypted, 'base64'));
        } catch (error) {
          throw new Error(`Could not decrypt the saved prompts.chat API key: ${error.message}`);
        }
        requestInit = {
          ...requestInit,
          headers: { PROMPTS_API_KEY: apiKey }
        };
      }
      transport = new this.StreamableHTTPClientTransport(new URL(server.url), {
        requestInit,
        redirectPolicy: 'same-origin'
      });
    } else {
      transport = new this.StdioClientTransport({
        command: server.command,
        args: server.args,
        cwd: server.cwd || undefined,
        stderr: 'ignore'
      });
    }
    const client = new this.Client({ name: 'Local Agent', version: '1.0.0' });
    const connection = { server, client, transport, state: 'connecting', tools: [] };
    this.connections.set(id, connection);
    this.lastErrors.delete(id);
    client.onclose = () => {
      if (this.connections.get(id) !== connection) return;
      this.connections.delete(id);
      this.lastErrors.set(id, 'The MCP server disconnected.');
      this.emit('change');
    };
    this.emit('change');

    try {
      await client.connect(transport, { timeout: 10000 });
      const response = await client.listTools({}, { timeout: 10000 });
      if (!response || !Array.isArray(response.tools)) {
        throw new Error('The server returned an invalid tool list.');
      }
      if (response.tools.length > MAX_TOOLS_PER_SERVER) {
        throw new Error(`The server returned ${response.tools.length} tools; the limit is ${MAX_TOOLS_PER_SERVER}.`);
      }
      const tools = response.tools.map(tool => validateTool(tool, id));
      if (new Set(tools.map(tool => tool.name)).size !== tools.length) {
        throw new Error('The server returned duplicate tool names.');
      }
      const otherToolCount = this.getConnectedTools().filter(tool => tool.serverId !== id).length;
      if (otherToolCount + tools.length > MAX_CONNECTED_TOOLS) {
        throw new Error(`Connected MCP servers can provide at most ${MAX_CONNECTED_TOOLS} tools.`);
      }
      const metadataBytes = [...this.getConnectedTools().filter(tool => tool.serverId !== id), ...tools.map(tool => ({
        ...tool,
        serverName: server.name
      }))].reduce((total, tool) => total + Buffer.byteLength(JSON.stringify({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        serverName: tool.serverName
      }), 'utf8'), 0);
      if (metadataBytes > MAX_CONNECTED_TOOL_METADATA_BYTES) {
        throw new Error('Connected MCP tool descriptions and schemas exceed the 24 KB total limit.');
      }
      if (this.connections.get(id) !== connection) {
        throw new Error('The MCP server disconnected before its tools could be loaded.');
      }
      connection.tools = tools;
      connection.state = 'connected';
      this.emit('change');
      return this.list();
    } catch (error) {
      if (this.connections.get(id) === connection) this.connections.delete(id);
      const message = error && error.message ? error.message : String(error);
      if (this.servers.some(item => item.id === id)) this.lastErrors.set(id, message);
      try {
        await client.close();
      } catch (closeError) {
        console.error('Could not close a failed MCP connection:', closeError);
      }
      this.emit('change');
      throw new Error(`Could not connect to "${server.name}": ${message}`);
    }
  }

  async disconnect(id) {
    const connection = this.connections.get(id);
    if (!connection) return this.list();
    if (connection.state === 'connecting') {
      throw new Error('Wait for the server connection attempt to finish before disconnecting it.');
    }
    this.connections.delete(id);
    this.emit('change');
    await connection.client.close();
    return this.list();
  }

  async callTool(actionName, args, signal) {
    const tool = this.getConnectedTools().find(candidate => candidate.actionName === actionName);
    if (!tool) throw new Error('The MCP tool is no longer connected. Reconnect its server and try again.');
    this.validateArguments(args);
    const connection = this.connections.get(tool.serverId);
    const result = await connection.client.callTool(
      { name: tool.name, arguments: args },
      { timeout: 60000, signal }
    );
    const output = formatToolResult(result);
    return output.length > MAX_RESULT_LENGTH
      ? `${output.slice(0, MAX_RESULT_LENGTH)}\n[Result truncated.]`
      : output;
  }

  async closeAll() {
    const connections = [...this.connections.values()];
    this.connections.clear();
    await Promise.all(connections.map(async connection => {
      try {
        await connection.client.close();
      } catch (error) {
        console.error(`Could not close MCP server "${connection.server.name}":`, error);
      }
    }));
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryPath, JSON.stringify(this.servers, null, 2), { encoding: 'utf8', flag: 'wx' });
      await fs.rename(temporaryPath, this.filePath);
    } catch (error) {
      try {
        await fs.rm(temporaryPath, { force: true });
      } catch (cleanupError) {
        console.error('Could not remove temporary MCP settings file:', cleanupError);
      }
      throw error;
    }
  }
}

function formatToolResult(result) {
  if (!result || typeof result !== 'object') throw new Error('The MCP server returned an invalid tool result.');
  const parts = [];
  if (result.structuredContent !== undefined) {
    parts.push(`Structured result:\n${JSON.stringify(result.structuredContent)}`);
  }
  if (Array.isArray(result.content)) {
    for (const item of result.content) {
      if (item && item.type === 'text' && typeof item.text === 'string' && result.structuredContent === undefined) {
        parts.push(item.text);
      } else if (item && item.type === 'resource_link' && typeof item.uri === 'string') {
        parts.push(`Resource link: ${JSON.stringify({
          name: item.name,
          title: item.title,
          uri: item.uri,
          description: item.description,
          mimeType: item.mimeType
        })}`);
      } else if (item && typeof item.type === 'string') {
        parts.push(`[${item.type} content omitted]`);
      }
    }
  }
  const output = parts.join('\n').trim() || 'The MCP server returned no textual content.';
  return result.isError ? `MCP server reported an error:\n${output}` : output;
}

module.exports = { McpServerManager, validateServerConfig, formatToolResult };
