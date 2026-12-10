const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchImageFromUrl, isPublicIpAddress } = require('../src/image-url');

const publicLookup = async () => [{ address: '93.184.216.34' }];

test('image URL checks reject private hosts and non-image responses', async () => {
  assert.equal(isPublicIpAddress('93.184.216.34'), true);
  assert.equal(isPublicIpAddress('127.0.0.1'), false);
  assert.equal(isPublicIpAddress('192.168.1.1'), false);
  let fetched = false;
  await assert.rejects(
    fetchImageFromUrl('http://127.0.0.1/private.png', {
      fetchImpl: async () => { fetched = true; },
      lookup: publicLookup
    }),
    /public host/
  );
  assert.equal(fetched, false);

  await assert.rejects(
    fetchImageFromUrl('https://images.example/test', {
      fetchImpl: async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
      lookup: publicLookup
    }),
    /did not return a supported/
  );
});

test('image URL downloads accept bounded supported image data', async () => {
  const result = await fetchImageFromUrl('https://images.example/photo', {
    fetchImpl: async () => new Response(Uint8Array.from([1, 2, 3]), {
      headers: { 'content-type': 'image/png' }
    }),
    lookup: publicLookup
  });
  assert.deepEqual(result, {
    name: 'image-from-url.png',
    mimeType: 'image/png',
    image: 'AQID'
  });
});

test('image redirects cannot reach private hosts', async () => {
  let fetchCount = 0;
  await assert.rejects(
    fetchImageFromUrl('https://images.example/redirect', {
      fetchImpl: async () => {
        fetchCount += 1;
        return new Response(null, {
          status: 302,
          headers: { location: 'http://127.0.0.1/internal.png' }
        });
      },
      lookup: publicLookup
    }),
    /public host/
  );
  assert.equal(fetchCount, 1);
});
