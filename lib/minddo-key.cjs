class KeyLookupError extends Error {
  constructor(message, status = 502, code = 'KEY_LOOKUP_FAILED') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function createKeyGetter({env = process.env, fetcher = fetch, now = Date.now, logger = console} = {}) {
  let cached;
  let pending;

  async function lookup(rejectedKey) {
    const base = env.KEYGEN_URL?.trim();
    const token = env.KEYGEN_TOKEN?.trim();
    if (!base || !token || base === 'paste-here' || token === 'paste-here') {
      throw new KeyLookupError('MindDo AI needs to be configured. Add KEYGEN_URL and KEYGEN_TOKEN on the server.', 503, 'AI_NOT_CONFIGURED');
    }
    let endpoint;
    try {
      endpoint = new URL(base);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error();
      endpoint.pathname = endpoint.pathname.replace(/\/+$/, '') + '/api/lookup-key';
    } catch {
      throw new KeyLookupError('MindDo AI needs a valid HTTPS key service URL.', 503, 'AI_NOT_CONFIGURED');
    }

    let response;
    let body;
    try {
      response = await fetcher(endpoint.href, {
        method:'POST',
        headers:{Authorization:`Bearer ${token}`, Accept:'application/json'},
        redirect:'error',
        signal:AbortSignal.timeout(10000)
      });
      body = await response.json();
    } catch {
      throw new KeyLookupError('Could not reach the MindDo key service. Please try again.');
    }
    if (!response.ok || body?.error) {
      const secrets = [token, rejectedKey, body?.apiKey].filter(value => typeof value === 'string' && value);
      const redact = value => secrets.reduce((output, secret) => output.replaceAll(secret,'[redacted]'), value)
        .replace(/[\r\n]/g,' ').trim().slice(0,1000);
      if (typeof body?.error?.fix === 'string') logger.error('MindDo key lookup:', redact(body.error.fix));
      const message = typeof body?.error?.message === 'string' ? redact(body.error.message) : '';
      throw new KeyLookupError(message || 'MindDo could not provide an AI key. Please try again.');
    }
    const expiresAt = typeof body?.expiresAt === 'string' ? Date.parse(body.expiresAt) : body?.expiresAt;
    if (typeof body?.apiKey !== 'string' || !body.apiKey.trim() || /\s/.test(body.apiKey)
      || !Number.isFinite(expiresAt) || expiresAt <= now()) {
      throw new KeyLookupError('MindDo returned an invalid or expired AI key. Please try again.');
    }
    cached = {key:body.apiKey, expiresAt};
    return cached.key;
  }

  async function getKey({rejectedKey} = {}) {
    if (rejectedKey) getKey.invalidate(rejectedKey);
    if (cached && now() < cached.expiresAt) return cached.key;
    if (!pending) {
      pending = lookup(rejectedKey).finally(() => { pending = undefined; });
    }
    return pending;
  }
  getKey.invalidate = key => {
    if (cached?.key === key) cached = undefined;
  };
  return getKey;
}

module.exports = {getKey:createKeyGetter(), createKeyGetter};
