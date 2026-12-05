import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const authSource = await readFile(new URL('../auth.js', import.meta.url), 'utf8');
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, String(value)), removeItem:key => values.delete(key)};
}
async function loadAuth({configured = true, user = null, error = null, cachedUser = user, local = {}} = {}) {
  let callback;
  const listeners = new Map();
  const redirects = [];
  const sessionStorage = storage({repairLoggedIn:'true'});
  const service = {auth:{
    onAuthStateChange:fn => { callback = fn; fn('INITIAL_SESSION', cachedUser ? {user:cachedUser} : null); },
    getUser:async () => ({data:{user}, error}),
    signOut:async () => { callback('SIGNED_OUT', null); return {error:null}; }
  }};
  const window = {
    sessionStorage, localStorage:storage(local), setTimeout, clearTimeout,
    location:{href:'https://repair.example/login.html', origin:'https://repair.example', pathname:'/workspace.html', search:'?from=test', hash:'#home', replace:url => redirects.push(url)},
    supabase:{createClient:() => service},
    addEventListener:(name, fn) => listeners.set(name, fn),
    dispatchEvent:event => listeners.get(event.type)?.(event)
  };
  const context = vm.createContext({window, URL, Date, atob, CustomEvent:class {constructor(type, options) {this.type = type; this.detail = options.detail;}}, document:{createElement:() => ({}), head:{append:script => script.onload()}}});
  const config = new vm.SourceTextModule(`export const SUPABASE_URL = ${JSON.stringify(configured ? 'https://project.supabase.co' : '')}; export const SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(configured ? 'sb_publishable_test' : '')};`, {context});
  const module = new vm.SourceTextModule(authSource, {context});
  await module.link(() => config); await module.evaluate(); await module.namespace.ready;
  return {auth:module.namespace, redirects, window, emit:(event, session) => callback(event, session)};
}
const confirmed = {id:'one', email:'member@example.com', email_confirmed_at:'2026-11-21T00:00:00Z', user_metadata:{displayName:'Member'}};

test('demo flag cannot grant access when Supabase is missing', async () => {
  const {auth, redirects, window} = await loadAuth({configured:false});
  assert.equal(window.sessionStorage.getItem('repairLoggedIn'), null);
  assert.equal(await auth.getUser(), null);
  await assert.rejects(auth.getClient(), /being set up/);
  await assert.rejects(auth.requireUser(), /Sign-in required/);
  assert.match(redirects[0], /^login.html\?next=/);
});
test('confirmed session can enter the workspace', async () => {
  const {auth, redirects} = await loadAuth({user:confirmed});
  assert.equal((await auth.requireUser()).id, confirmed.id);
  assert.deepEqual(redirects, []);
});
test('unconfirmed and rejected sessions cannot enter the workspace', async () => {
  const unconfirmed = await loadAuth({user:{...confirmed, email_confirmed_at:null}});
  await assert.rejects(unconfirmed.auth.requireUser(), /Sign-in required/);
  const rejected = await loadAuth({user:confirmed, error:{message:'revoked'}});
  assert.equal(await rejected.auth.getUser(), null);
  await assert.rejects(rejected.auth.requireUser(), /Sign-in required/);
});
test('destination permits only internal workspace pages and preserves the item query', async () => {
  const {auth} = await loadAuth({configured:false});
  assert.equal(auth.safeDestination('database.html?category=Home#items'), 'database.html?category=Home#items');
  assert.equal(auth.safeDestination('profile.html'), 'profile.html');
  assert.equal(auth.safeDestination('moderation.html'), 'moderation.html');
  for (const url of ['https://evil.example', '//evil.example', 'javascript:alert(1)', 'https://[', 'login.html']) assert.equal(auth.safeDestination(url), 'workspace.html');
});
test('profiles are scoped to the signed-in account and use confirmed email', async () => {
  const {auth} = await loadAuth({user:confirmed, local:{repairProfile:JSON.stringify({displayName:'Old shared demo'}), 'repairProfile:one':JSON.stringify({avatar:'local-photo', email:'wrong@example.com'}), 'repairProfile:two':JSON.stringify({avatar:'other-account-photo'})}});
  assert.equal(auth.profileKey(), 'repairProfile:one');
  assert.equal(auth.getProfile().displayName, 'Member');
  assert.equal(auth.getProfile().email, confirmed.email);
  assert.equal(auth.getProfile().avatar, 'local-photo');
});
test('password recovery needs a recovery event and clears after use', async () => {
  const {auth, emit} = await loadAuth({user:confirmed});
  assert.equal(Boolean(auth.hasRecoverySession()), false);
  emit('PASSWORD_RECOVERY', {user:confirmed});
  assert.equal(Boolean(auth.hasRecoverySession()), true);
  auth.clearRecoverySession();
  assert.equal(Boolean(auth.hasRecoverySession()), false);
});
test('signout ends the Supabase session', async () => {
  const {auth, window} = await loadAuth({user:confirmed});
  await auth.signOut();
  assert.equal(await auth.getUser(), null);
  assert.equal(window.location.href, 'index.html');
});
