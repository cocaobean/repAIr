import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './auth-config.js';

let client = null;
let currentUser = null;
let setupError = '';
const recoveryKey = 'repairPasswordRecovery';
export const profileKey = () => currentUser ? `repairProfile:${currentUser.id}` : null;

async function initialize() {
  // Retire the demo flag; it is never accepted as authentication.
  window.sessionStorage.removeItem('repairLoggedIn');
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    setupError = 'Account access is being set up. Please try again shortly.';
    return;
  }
  try {
    if (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_')) throw new Error('Invalid public configuration.');
    if (SUPABASE_PUBLISHABLE_KEY.startsWith('eyJ')) {
      const payload = JSON.parse(atob(SUPABASE_PUBLISHABLE_KEY.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role !== 'anon') throw new Error('Invalid public configuration.');
    }
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = window.setTimeout(() => reject(new Error('Sign-in took too long to load. Please refresh and try again.')), 10000);
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
      script.onload = () => { window.clearTimeout(timeout); resolve(); };
      script.onerror = () => { window.clearTimeout(timeout); reject(new Error('Unable to load sign-in. Check your connection and try again.')); };
      document.head.append(script);
    });
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
    client.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      if (event === 'PASSWORD_RECOVERY') window.sessionStorage.setItem(recoveryKey, String(Date.now()));
      window.dispatchEvent(new CustomEvent('repair:auth', { detail:{ event, user:currentUser } }));
    });
    const { data, error } = await client.auth.getUser();
    currentUser = error ? null : data.user;
  } catch (error) {
    setupError = error.message || 'Unable to connect to account services.';
  }
}
export const ready = initialize();
export async function getUser() { await ready; return currentUser; }
export async function getWorkspaceUser() {
  const user = await getUser();
  return user?.email_confirmed_at ? user : {id:'local-guest',isGuest:true};
}
export async function getClient() {
  await ready;
  if (!client || setupError) throw new Error(setupError || 'Sign-in is unavailable. Please try again.');
  return client;
}
export function safeDestination(value) {
  let url;
  try { url = new URL(value || 'workspace.html', window.location.href); } catch { return 'workspace.html'; }
  if (url.origin !== window.location.origin || !['/workspace.html', '/profile.html', '/database.html', '/diagnosis.html', '/moderation.html'].includes(url.pathname)) return 'workspace.html';
  return url.pathname.slice(1) + url.search + url.hash;
}
export async function requireUser() {
  const user = await getUser();
  if (!user?.email_confirmed_at) {
    const next = window.location.pathname.slice(1) + window.location.search + window.location.hash;
    window.location.replace('login.html?next=' + encodeURIComponent(safeDestination(next)));
    throw new Error('Sign-in required.');
  }
  window.addEventListener('repair:auth', event => {
    if (event.detail.event === 'SIGNED_OUT') window.location.replace('login.html');
  });
  return user;
}
export async function signOut() {
  const service = await getClient();
  const { error } = await service.auth.signOut();
  if (error) throw error;
  window.sessionStorage.removeItem(recoveryKey);
  window.location.href = 'index.html';
}
export function getProfile(user = currentUser) {
  if (!user) return {};
  let local = {};
  try { local = JSON.parse(window.localStorage.getItem(`repairProfile:${user.id}`) || '{}'); } catch {}
  return { ...local, ...user.user_metadata, displayName:user.user_metadata?.displayName || user.email?.split('@')[0] || 'Your workspace', email:user.email };
}
export function hasRecoverySession() {
  const timestamp = Number(window.sessionStorage.getItem(recoveryKey));
  return currentUser && timestamp > Date.now() - 60 * 60 * 1000;
}
export function clearRecoverySession() { window.sessionStorage.removeItem(recoveryKey); }

