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
  const surfaceClasses = new Set();
  const surfaceEvents = new Map();
  const surface = {
    classList:{add:name => surfaceClasses.add(name), remove:name => surfaceClasses.delete(name)},
    style:{setProperty:(key, value) => properties.set(key, value)},
    getBoundingClientRect:() => ({left:10, top:20}),
    addEventListener:(name, callback) => surfaceEvents.set(name, callback)
  };
  const item = {
    classList:{add() {}},
    style:{setProperty:(key, value) => properties.set(key, value)},
    getBoundingClientRect() {
      const offset = parseFloat(properties.get('--scroll-slide')) || 0;
      return {top:top + offset, bottom:top + offset + height, height};
    }
  };
  const context = vm.createContext({
    document:{
      querySelector:() => null,
      querySelectorAll:selector => selector.includes('.hero >') ? [item] : selector === '.blueprint-surface' ? [surface] : []
    },
    window:{
      innerHeight:800,
      addEventListener:(name, callback) => listeners.set(name, callback),
      requestAnimationFrame:callback => frames.push(callback)
    }
  });
  const auth = new vm.SourceTextModule('export const getUser = async () => null; export const getProfile = () => ({});', {context});
  const module = new vm.SourceTextModule(source, {context});
  await module.link(() => auth); await module.evaluate();
  assert.equal(properties.has('--scroll-opacity'), false, 'No fade runs before scrolling');
  const scrollTo = position => {
    top = position; listeners.get('scroll')(); frames.splice(0).forEach(frame => frame());
    return Number(properties.get('--scroll-opacity'));
  };
  assert.equal(scrollTo(800), 0);
  assert.equal(scrollTo(650), .5);
  assert.equal(properties.get('--scroll-slide'), '18px');
  assert.equal(scrollTo(550), 1);
  assert.equal(scrollTo(50), .5);
  assert.equal(properties.get('--scroll-slide'), '-18px');
  assert.equal(scrollTo(-100), 0);
  assert.equal(scrollTo(50), .5);
  assert.equal(scrollTo(200), 1);
  assert.equal(scrollTo(650), .5);
  assert.equal(scrollTo(800), 0);
  assert.equal(frames.length, 0, 'No follow-up frame resets opacity after scrolling stops');

  surfaceEvents.get('pointermove')({pointerType:'touch', clientX:40, clientY:50});
  assert.equal(surfaceClasses.has('blueprint-active'), false);
  surfaceEvents.get('pointermove')({pointerType:'mouse', clientX:40, clientY:50});
  assert.equal(surfaceClasses.has('blueprint-active'), true);
  assert.equal(properties.get('--blueprint-x'), '30px');
  assert.equal(properties.get('--blueprint-y'), '30px');
  assert.equal(properties.get('--blueprint-trail-x'), '30px');
  assert.equal(properties.get('--blueprint-trail-y'), '30px');
  surfaceEvents.get('pointerleave')();
  assert.equal(surfaceClasses.has('blueprint-active'), false);
});
