const test = require('node:test');
const assert = require('node:assert/strict');
const {createKeyGetter} = require('../lib/minddo-key.cjs');

test('key lookups share an in-flight request and refresh at expiration',async () => {
  let now = Date.parse('2026-01-01T00:00:00Z');
  let count = 0;
  const getKey = createKeyGetter({
    env:{KEYGEN_URL:'https://minddo.example/base/',KEYGEN_TOKEN:'mock-token'},
    now:() => now,
    fetcher:async (url, options) => {
      assert.equal(url,'https://minddo.example/base/api/lookup-key');
      assert.equal(options.redirect,'error');
      return Response.json({apiKey:'mock-key-'+(++count),expiresAt:new Date(now+1000).toISOString()});
    }
  });
  assert.deepEqual(await Promise.all([getKey(),getKey()]),['mock-key-1','mock-key-1']);
  now += 999;
  assert.equal(await getKey(),'mock-key-1');
  now += 1;
  assert.equal(await getKey(),'mock-key-2');
  assert.equal(await getKey({rejectedKey:'mock-key-1'}),'mock-key-2');
  assert.equal(count,2);
});
