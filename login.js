import { ready, getClient, getUser, safeDestination, hasRecoverySession, clearRecoverySession } from './auth.js';

const params = new URLSearchParams(window.location.search);
const destination = safeDestination(params.get('next'));
const status = document.querySelector('#auth-message');
const tabs = document.querySelectorAll('[data-auth-mode]');
const forms = document.querySelectorAll('[data-auth-form]');
let busy = false;

function message(text, error = false) {
  status.textContent = text;
  status.classList.toggle('auth-error', error);
}
function setMode(mode) {
  if (!['signin','signup','forgot','reset'].includes(mode)) mode = 'signin';
  forms.forEach(form => { form.hidden = form.dataset.authForm !== mode; });
  tabs.forEach(tab => {
    tab.setAttribute('aria-selected', String(tab.dataset.authMode === mode));
    tab.tabIndex = tab.dataset.authMode === mode ? 0 : -1;
  });
  document.querySelector('#auth-heading').textContent = ({signin:'Welcome back.', signup:'Create your account.', forgot:'Reset your password.', reset:'Choose a new password.'})[mode];
  document.querySelector('#auth-copy').textContent = ({signin:'Sign in to pick up where you left off.', signup:'Join repAIr. Confirm your email to start your repair workspace.', forgot:'We’ll email you a secure link to reset your password.', reset:'Enter a new password for your repAIr account.'})[mode];
  message('');
}
tabs.forEach(tab => {
  tab.addEventListener('click', () => { if (!busy) setMode(tab.dataset.authMode); });
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const target = Array.from(tabs).find(item => item !== tab);
    target.focus(); target.click();
  });
});
document.querySelectorAll('[data-show-auth]').forEach(button => button.addEventListener('click', () => {
  if (!busy) setMode(button.dataset.showAuth);
}));

async function submit(form, action) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('form button, [data-auth-mode]').forEach(button => { button.disabled = true; });
  form.setAttribute('aria-busy', 'true');
  message('Please wait…');
  try { await action(await getClient(), new FormData(form)); }
  catch (error) { message(error.message || 'Something went wrong. Please try again.', true); }
  finally {
    busy = false;
    form.removeAttribute('aria-busy');
    document.querySelectorAll('form button, [data-auth-mode]').forEach(button => { button.disabled = false; });
  }
}
function callbackUrl(mode) {
  const url = new URL('login.html', window.location.href);
  url.searchParams.set('mode', mode);
  url.searchParams.set('next', destination);
  return url.href;
}
document.querySelector('#login-form').addEventListener('submit', event => {
  event.preventDefault();
  submit(event.currentTarget, async (client, values) => {
    const { data, error } = await client.auth.signInWithPassword({email:String(values.get('email')).trim(), password:String(values.get('password'))});
    if (error) throw error;
    if (!data.user?.email_confirmed_at) throw new Error('Please confirm your email before signing in.');
    window.location.replace(destination);
  });
});
document.querySelector('#signup-form').addEventListener('submit', event => {
  event.preventDefault();
  submit(event.currentTarget, async (client, values) => {
    const password = String(values.get('password'));
    if (password !== values.get('confirm')) throw new Error('Your passwords do not match.');
    if (!String(values.get('name')).trim()) throw new Error('Enter a username.');
    const { data, error } = await client.auth.signUp({
      email:String(values.get('email')).trim(), password,
      options:{data:{displayName:String(values.get('name')).trim()}, emailRedirectTo:callbackUrl('confirmed')}
    });
    if (error) throw error;
    if (data.session) {
      if (!data.user?.email_confirmed_at) throw new Error('Please confirm your email first.');
      window.location.replace(destination);
      return;
    }
    event.target.reset();
    message('Check your inbox to confirm your email. Then come back to sign in.');
  });
});
document.querySelector('#forgot-form').addEventListener('submit', event => {
  event.preventDefault();
  submit(event.currentTarget, async (client, values) => {
    const { error } = await client.auth.resetPasswordForEmail(String(values.get('email')).trim(), {redirectTo:callbackUrl('reset')});
    if (error) throw error;
    message('If an account exists for that email, a password-reset link is on its way.');
  });
});
document.querySelector('#reset-form').addEventListener('submit', event => {
  event.preventDefault();
  submit(event.currentTarget, async (client, values) => {
    if (!hasRecoverySession()) throw new Error('Please request a fresh password-reset link.');
    const password = String(values.get('password'));
    if (password !== values.get('confirm')) throw new Error('Your passwords do not match.');
    const { error } = await client.auth.updateUser({password});
    if (error) throw error;
    clearRecoverySession();
    event.target.reset();
    setMode('signin');
    message('Password updated. You can now sign in with your new password.');
    await client.auth.signOut();
  });
});
document.querySelector('#resend-confirmation').addEventListener('click', () => {
  const form = document.querySelector('#login-form');
  if (!form.querySelector('[name=email]').reportValidity()) return;
  submit(form, async client => {
    const { error } = await client.auth.resend({type:'signup', email:form.querySelector('[name=email]').value.trim(), options:{emailRedirectTo:callbackUrl('confirmed')}});
    if (error) throw error;
    message('If your email needs confirmation, a new link is on its way.');
  });
});

setMode(params.get('mode') === 'signup' ? 'signup' : params.get('mode') === 'reset' ? 'reset' : 'signin');
const callbackError = new URLSearchParams(window.location.hash.slice(1)).get('error_description') || params.get('error_description');
await ready;
const user = await getUser();
if (callbackError) message(callbackError, true);
else if (params.get('mode') === 'reset') {
  if (!hasRecoverySession()) message('This reset link has expired or was already used. Request a new one.', true);
} else if (user && params.get('mode') === 'confirmed') window.location.replace(destination);
try { await getClient(); } catch (error) { message(error.message, true); }
