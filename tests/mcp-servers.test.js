const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { McpServerManager, formatToolResult } = require('../src/mcp-servers');

async function createFixture(toolSchema = { type: 'object', properties: {} }) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'local-agent-mcp-'));
  const clients = [];
  const transports = [];
  const httpTransports = [];

  class FakeTransport {
    constructor(options) {
      this.options = options;
      transports.push(this);
    }
  }

  class FakeHttpTransport {
    constructor(url, options) {
      this.url = url;
      this.options = options;
      httpTransports.push(this);
    }
  }

  class FakeClient {
    constructor() {
      this.closed = false;
      clients.push(this);
    }

    async connect(transport, options) {
      this.transport = transport;
      this.connectOptions = options;
    }

    async listTools(_params, options) {
      this.listOptions = options;
      return {
        tools: [{ name: 'echo', description: 'Returns a short result.', inputSchema: toolSchema }]
      };
    }

    async callTool(params, options) {
      this.call = { params, options };
      return { content: [{ type: 'text', text: 'MCP result' }] };
    }

    async close() {
      this.closed = true;
      if (this.onclose) this.onclose();
    }
  }

  const dependencies = {
    Client: FakeClient,
    StdioClientTransport: FakeTransport,
    StreamableHTTPClientTransport: FakeHttpTransport,
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: value => Buffer.from(`encrypted:${value}`, 'utf8'),
      decryptString: value => {
        const decrypted = value.toString('utf8');
        if (!decrypted.startsWith('encrypted:')) throw new Error('Invalid encrypted test value.');
        return decrypted.slice('encrypted:'.length);
      }
    }
  };

  return {
    directory,
    clients,
    transports,
    httpTransports,
    dependencies,
    manager: new McpServerManager(path.join(directory, 'servers.json'), dependencies)
  };
}

test('persists server settings without returning arguments to the renderer', async t => {
  const fixture = await createFixture();
  t.after(() => fs.rm(fixture.directory, { recursive: true, force: true }));

  const servers = await fixture.manager.add({
    name: 'Filesystem',
    command: 'node.exe',
    args: ['server.js', '--token', 'secret-value'],
    cwd: 'C:\\servers'
  });

  assert.equal(servers.length, 1);
  assert.equal(servers[0].argumentCount, 3);
  assert.equal(Object.hasOwn(servers[0], 'args'), false);

  const reloaded = new McpServerManager(path.join(fixture.directory, 'servers.json'));
  const persisted = await reloaded.list();
  assert.equal(persisted[0].name, 'Filesystem');
  assert.equal(persisted[0].state, 'disconnected');
});

test('connects with shell-free stdio, exposes unique tool aliases, and calls the right server', async t => {
  const fixture = await createFixture();
  t.after(() => fs.rm(fixture.directory, { recursive: true, force: true }));

  const first = (await fixture.manager.add({ name: 'First', command: 'node.exe', args: [] }))[0];
  const second = (await fixture.manager.add({ name: 'Second', command: 'node.exe', args: [] }))[1];
  await fixture.manager.connect(first.id);
  await fixture.manager.connect(second.id);

  assert.equal(fixture.transports[0].options.command, 'node.exe');
  assert.equal(fixture.transports[0].options.stderr, 'ignore');
  assert.equal(fixture.transports[0].options.cwd, undefined);
  assert.equal(fixture.clients[0].connectOptions.timeout, 10000);

  const tools = fixture.manager.getConnectedTools();
  assert.equal(tools.length, 2);
  assert.notEqual(tools[0].actionName, tools[1].actionName);
  assert.equal(fixture.manager.getToolInfo(tools[0].actionName).toolName, 'echo');

  const controller = new AbortController();
  assert.equal(await fixture.manager.callTool(tools[0].actionName, { message: 'hi' }, controller.signal), 'MCP result');
  assert.deepEqual(fixture.clients[0].call.params, { name: 'echo', arguments: { message: 'hi' } });
  assert.equal(fixture.clients[0].call.options.signal, controller.signal);
  await assert.rejects(
    fixture.manager.callTool(tools[0].actionName, { payload: 'x'.repeat(7000) }),
    /6 KB limit/
  );

  await fixture.manager.disconnect(first.id);
  assert.equal((await fixture.manager.list())[0].state, 'disconnected');
});

test('surfaces invalid tool schemas and records a failed connection state', async t => {
  const fixture = await createFixture(null);
  t.after(() => fs.rm(fixture.directory, { recursive: true, force: true }));

  const server = (await fixture.manager.add({ name: 'Broken', command: 'node.exe', args: [] }))[0];
  await assert.rejects(fixture.manager.connect(server.id), /no valid input schema/i);
  const listed = await fixture.manager.list();
  assert.equal(listed[0].state, 'error');
  assert.match(listed[0].error, /no valid input schema/i);
  assert.equal(fixture.clients[0].closed, true);
});

test('rejects duplicate names and malformed command arguments', async t => {
  const fixture = await createFixture();
  t.after(() => fs.rm(fixture.directory, { recursive: true, force: true }));

  await fixture.manager.add({ name: 'Server', command: 'node.exe', args: [] });
  await assert.rejects(
    fixture.manager.add({ name: 'server', command: 'node.exe', args: [] }),
    /already exists/i
  );
  await assert.rejects(
    fixture.manager.add({ name: 'Invalid', command: 'node.exe', args: [42] }),
    /arguments must be a list/i
  );
});

test('connects to prompts.chat over HTTPS and keeps its optional API key encrypted', async t => {
  const fixture = await createFixture();
  t.after(() => fs.rm(fixture.directory, { recursive: true, force: true }));

  let servers = await fixture.manager.configurePromptsChat('');
  const server = servers.find(item => item.provider === 'prompts.chat');
  assert.equal(server.url, 'https://prompts.chat/api/mcp');
  assert.equal(server.hasApiKey, false);

  await fixture.manager.connect(server.id);
  assert.equal(fixture.httpTransports[0].url.href, 'https://prompts.chat/api/mcp');
  assert.equal(fixture.httpTransports[0].options.requestInit.headers, undefined);
  assert.equal(fixture.httpTransports[0].options.redirectPolicy, 'same-origin');

  await fixture.manager.disconnect(server.id);
  servers = await fixture.manager.configurePromptsChat('test-api-key');
  assert.equal(servers.find(item => item.provider === 'prompts.chat').hasApiKey, true);
  const saved = await fs.readFile(path.join(fixture.directory, 'servers.json'), 'utf8');
  assert.equal(saved.includes('test-api-key'), false);
  const reloaded = new McpServerManager(path.join(fixture.directory, 'servers.json'), fixture.dependencies);
  assert.equal((await reloaded.list()).find(item => item.provider === 'prompts.chat').hasApiKey, true);

  await fixture.manager.connect(server.id);
  assert.equal(fixture.httpTransports[1].options.requestInit.headers.PROMPTS_API_KEY, 'test-api-key');
  servers = await fixture.manager.clearPromptsChatApiKey(server.id);
  assert.equal(servers.find(item => item.provider === 'prompts.chat').hasApiKey, false);
  assert.equal(servers.find(item => item.provider === 'prompts.chat').state, 'disconnected');
});

test('preserves structured MCP results and prompts.chat resource links', () => {
  const output = formatToolResult({
    structuredContent: { count: 1, prompt: { id: 'abc' } },
    content: [
      { type: 'text', text: '{"count":1,"prompt":{"id":"abc"}}' },
      { type: 'resource_link', name: 'Prompt', uri: 'prompts-chat://prompts/abc' }
    ]
  });

  assert.match(output, /"count":1/);
  assert.match(output, /prompts-chat:\/\/prompts\/abc/);
});
