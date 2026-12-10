const test = require('node:test');
const assert = require('node:assert/strict');
const { createPowerShellRunner } = require('../src/security-audit');

test('runs a fixed PowerShell script and parses its JSON report', async () => {
  let invocation;
  const run = createPowerShellRunner((...args) => {
    invocation = args;
    args[args.length - 1](null, '{"secureBoot":false}', '');
  });

  const report = await run('fixed audit script');

  assert.equal(report.secureBoot, false);
  assert.equal(invocation[0], 'powershell.exe');
  assert.deepEqual(invocation[1].slice(-2), ['-Command', 'fixed audit script']);
  assert.equal(invocation[2].shell, undefined);
});

test('surfaces PowerShell errors instead of returning a success-shaped report', async () => {
  const run = createPowerShellRunner((_exe, _args, _options, callback) => {
    callback(new Error('exit code 1'), '', 'Access denied');
  });

  await assert.rejects(run('fixed audit script'), /PowerShell security check failed: Access denied/);
});

test('reports malformed PowerShell output as an error', async () => {
  const run = createPowerShellRunner((_exe, _args, _options, callback) => {
    callback(null, 'not json', '');
  });

  await assert.rejects(run('fixed audit script'), /Could not parse the PowerShell security report/);
});
