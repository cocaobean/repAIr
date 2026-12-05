import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('content fades at both viewport edges and reverses immediately with scrolling', async () => {
  const source = await readFile(new URL('../script.js', import.meta.url), 'utf8');
  let top = 900;
  const height = 100;
  const properties = new Map();
  const listeners = new Map();
  const frames = [];
  const rootClasses = new Set();
  let idleCallback;
  const item = {classList:{add() {}}, style:{setProperty:(key, value) => properties.set(key, value)}, getBoundingClientRect:() => ({top, bottom:top + height, height})};
  const context = vm.createContext({
    document:{
      documentElement:{classList:{add:name => rootClasses.add(name), remove:name => rootClasses.delete(name)}},
      querySelector:() => null,
      querySelectorAll:selector => selector.includes('.hero >') ? [item] : []
    },
    window:{
      innerHeight:800,
      addEventListener:(name, callback) => listeners.set(name, callback),
      requestAnimationFrame:callback => frames.push(callback),
      setTimeout:callback => { idleCallback = callback; return 1; },
      clearTimeout:() => { idleCallback = undefined; }
    }
  });
  const auth = new vm.SourceTextModule('export const getUser = async () => null; export const getProfile = () => ({});', {context});
  const module = new vm.SourceTextModule(source, {context});
  await module.link(() => auth); await module.evaluate();
  assert.equal(properties.has('--scroll-opacity'), false, 'No fade runs before scrolling');
  assert.equal(rootClasses.has('is-scrolling'), false);
  assert.equal(listeners.has('resize'), false);
  const scrollTo = position => {
    top = position; listeners.get('scroll')(); frames.splice(0).forEach(frame => frame());
    return Number(properties.get('--scroll-opacity'));
  };
  assert.equal(scrollTo(800), 0);
  assert.equal(rootClasses.has('is-scrolling'), true);
  assert.equal(scrollTo(750), .5);
  assert.equal(scrollTo(600), 1);
  assert.equal(scrollTo(-50), .5);
  assert.equal(scrollTo(-100), 0);
  assert.equal(scrollTo(-50), .5);
  assert.equal(scrollTo(200), 1);
  assert.equal(scrollTo(750), .5);
  assert.equal(scrollTo(800), 0);
  idleCallback();
  assert.equal(rootClasses.has('is-scrolling'), false, 'Fades turn off when scrolling stops');
});
