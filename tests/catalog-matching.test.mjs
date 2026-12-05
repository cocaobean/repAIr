import assert from 'node:assert/strict';
import test from 'node:test';
import { builtInTypes, findItemMatches, isListedItem } from '../catalog-matching.js';

test('item lookup prefers a specific type and does not guess an unlisted object', () => {
  assert.deepEqual(findItemMatches('my road bike',builtInTypes),[{item:'Road bike',category:'Vehicles',model:''}]);
  assert.deepEqual(findItemMatches('Google Fiber Wi-Fi rounter',builtInTypes),[]);
  assert.deepEqual(findItemMatches('faucet',builtInTypes),[{item:'Faucets',category:'Home',model:''}]);
});

test('exact known models outrank general types and a new model still needs review', () => {
  const model = {item:'Vacuum cleaner',category:'Home',model:'V15 Detect'};
  const rows = [model,{...model,model:''}];
  assert.deepEqual(findItemMatches('Vacuum cleaner V15-Detect',rows),[model]);
  assert.equal(isListedItem({...model, model:'V16'},rows),false);
  assert.equal(isListedItem({...model, model:''},rows),true);
});
