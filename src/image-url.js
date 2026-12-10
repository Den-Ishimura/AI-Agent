const dns = require('dns').promises;
const net = require('net');

function isPublicIpAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0) || a >= 224);
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      return net.isIP(mapped) === 4 && isPublicIpAddress(mapped);
    }
    return /^(?:2|3)/.test(normalized) && !normalized.startsWith('2001:db8:');
  }
  return false;
}

async function assertPublicImageHost(url, lookup = dns.lookup) {
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new Error('Image URLs must point to a public host.');
  }
  const addresses = net.isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(entry => !isPublicIpAddress(entry.address))) {
    throw new Error('Image URLs must point to a public host, not a local or private network.');
  }
}

async function fetchImageFromUrl(rawUrl, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const lookup = options.lookup || dns.lookup;
  const input = String(rawUrl || '').trim();
  if (input.length > 2048) throw new Error('Image URLs must be no longer than 2,048 characters.');

  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Enter a valid image URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use an HTTP(S) image URL without embedded credentials.');
  }

  let response;
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    await assertPublicImageHost(url, lookup);
    response = await fetchImpl(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'Local-Agent/1.0' }
    });
    if (response.status < 300 || response.status >= 400) break;
    const location = response.headers.get('location');
    if (!location || redirect === 3) throw new Error('The image URL redirected too many times.');
    url = new URL(location, url);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('The image URL redirected to an unsupported address.');
    }
  }

  if (!response || !response.ok) {
    throw new Error(`Image server returned HTTP ${response ? response.status : 'no response'}.`);
  }
  const mimeType = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const supportedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp']);
  if (!supportedTypes.has(mimeType)) {
    throw new Error('The URL did not return a supported PNG, JPEG, WebP, GIF, or BMP image.');
  }
  const declaredLength = Number(response.headers.get('content-length') || 0);
  const maxBytes = 6 * 1024 * 1024;
  if (declaredLength > maxBytes || !response.body) {
    throw new Error('Images must be no larger than 6 MB.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('Images must be no larger than 6 MB.');
    }
    chunks.push(Buffer.from(value));
  }
  if (!size) throw new Error('The image response was empty.');

  const extension = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/bmp': 'bmp'
  }[mimeType];
  return {
    name: `image-from-url.${extension}`,
    mimeType,
    image: Buffer.concat(chunks).toString('base64')
  };
}

module.exports = { assertPublicImageHost, fetchImageFromUrl, isPublicIpAddress };
