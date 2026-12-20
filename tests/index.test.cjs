const test = require('node:test');
const assert = require('node:assert/strict');
const requestJsonRpc2 = require('../dist/index.cjs');

test('CommonJS exports the function directly', () => {
  assert.equal(typeof requestJsonRpc2, 'function');
  assert.equal(Object.hasOwn(requestJsonRpc2, 'default'), false);
});

test('CJS supports custom abort signal', async () => {
  const controller = new AbortController();
  controller.abort();

  const result = await requestJsonRpc2({
    url: '/api',
    body: {
      id: '91135888-8aab-11ed-87f1-4fdf7c5ebb6e',
      method: 'ping',
      params: {
        foo: 'bar',
      },
    },
    signal: controller.signal,
  });

  assert.equal(result.jsonrpc, '2.0');
  assert.equal(result.error.code, -32099);
});
