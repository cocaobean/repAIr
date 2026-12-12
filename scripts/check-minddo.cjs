const {getKey} = require('../lib/minddo-key.cjs');

async function requestModels(key) {
  return fetch('https://api.openai.com/v1/models', {
    headers:{Authorization:`Bearer ${key}`},
    redirect:'error',
    signal:AbortSignal.timeout(10000)
  });
}

async function main() {
  let key = await getKey();
  let response = await requestModels(key);
  if (response.status === 401) {
    await response.body?.cancel();
    key = await getKey({rejectedKey:key});
    response = await requestModels(key);
    if (response.status === 401) getKey.invalidate(key);
  }
  if (!response.ok) {
    throw new Error(`OpenAI model lookup returned HTTP ${response.status}.`);
  }
  const {data} = await response.json();
  const matching = Array.isArray(data)
    ? [...new Set(data.map(model => model?.id)
        .filter(id => typeof id === 'string' && /^[A-Za-z0-9._:-]+$/.test(id) && /luna/i.test(id)))]
    : [];
  if (matching.length === 0) throw new Error('OpenAI returned no model ID containing “luna” for this MindDo token.');
  if (matching.length > 1) throw new Error('OpenAI returned multiple model IDs containing “luna”. Confirm which one MindDo expects.');
  process.stdout.write(matching[0] + '\n');
}

main().catch(error => {
  console.error(error.status ? error.message : error instanceof TypeError || error instanceof SyntaxError
    ? 'Could not read the OpenAI model list.'
    : error.message);
  process.exitCode = 1;
});
