const byId = id => document.getElementById(id);
const dialog = byId('auth-dialog');
const form = byId('auth-form');
let mode = 'login';
let user = null;
let walletVisible = false;
let currentPage = 'home';
const staticMode = location.hostname.endsWith('.github.io');
const accountsKey = 'spirit_coin_demo_accounts_v1';
const sessionKey = 'spirit_coin_demo_session_v1';

async function localAuth(path, body) {
  const accounts = JSON.parse(localStorage.getItem(accountsKey) || '{}');
  if (path === 'me') {
    const email = localStorage.getItem(sessionKey);
    const account = email ? accounts[email] : null;
    return { user: account ? { name: account.name, email } : null };
  }
  if (path === 'logout') {
    localStorage.removeItem(sessionKey);
    return { ok: true };
  }
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
    throw new Error('Проверьте почту и пароль. Пароль должен содержать от 8 до 128 символов.');
  }
  if (path === 'register') {
    const name = String(body.name || '').trim();
    if (!name || name.length > 60) throw new Error('Укажите имя до 60 символов.');
    if (accounts[email]) throw new Error('Аккаунт с такой почтой уже существует в этом браузере.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, key, 256);
    const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    accounts[email] = { name, salt: hex(salt), passwordHash: hex(new Uint8Array(bits)) };
    localStorage.setItem(accountsKey, JSON.stringify(accounts));
    localStorage.setItem(sessionKey, email);
    return { user: { name, email } };
  }
  const account = accounts[email];
  if (!account) throw new Error('Неверная почта или пароль.');
  const salt = Uint8Array.from(account.salt.match(/../g), byte => parseInt(byte, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, key, 256));
  const actual = Array.from(bits, byte => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== account.passwordHash) throw new Error('Неверная почта или пароль.');
  localStorage.setItem(sessionKey, email);
  return { user: { name: account.name, email } };
}
async function api(path, body) {
  if (staticMode) return localAuth(path, body);
  const response = await fetch('/api/' + path, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось выполнить запрос.');
  return result;
}
function setMode(next) {
  mode = next;
  const register = mode === 'register';
  byId('name-field').hidden = !register;
  form.elements.name.required = register;
  form.elements.password.autocomplete = register ? 'new-password' : 'current-password';
  byId('auth-title').textContent = register ? 'Регистрация' : 'Вход';
  byId('auth-description').textContent = register ? 'Создайте аккаунт Spirit Coin.' : 'Войдите в свой аккаунт Spirit Coin.';
  byId('static-auth-notice').hidden = !staticMode;
  if (staticMode) byId('auth-description').textContent = register
    ? 'Создайте демонстрационный аккаунт для этого браузера.'
    : 'Войдите в демонстрационный аккаунт этого браузера.';
  byId('submit-auth').firstChild.textContent = register ? (staticMode ? 'Создать демо-аккаунт ' : 'Создать аккаунт ') : 'Войти ';
  byId('switch-text').textContent = register ? 'Уже есть аккаунт?' : 'Нет аккаунта?';
  byId('switch-auth').textContent = register ? 'Войти' : 'Зарегистрироваться';
  byId('form-error').textContent = '';
}
function openAuth(next) {
  form.reset();
  setMode(next);
  dialog.showModal();
  (next === 'register' ? form.elements.name : form.elements.email).focus();
}
function render() {
  byId('guest-actions').hidden = !!user;
  byId('user-actions').hidden = !user;
  byId('guest-hero').hidden = !!user;
  byId('user-hero').hidden = !user;
  byId('landing').hidden = (walletVisible && !!user) || currentPage !== 'home';
  byId('markets').hidden = walletVisible || currentPage !== 'markets';
  byId('faq').hidden = walletVisible || currentPage !== 'faq';
  byId('dashboard').hidden = !walletVisible || !user;
  byId('welcome').textContent = user ? 'Здравствуйте, ' + user.name + '.' : '';
  if (staticMode) byId('dashboard-notice').textContent = 'Демо-режим. Аккаунт хранится только в этом браузере. Реальные балансы и переводы не подключены.';
  byId('about-link').classList.toggle('active', !walletVisible && currentPage === 'home' && location.hash === '#about');
  byId('home-link').classList.toggle('active', !walletVisible && currentPage === 'home' && location.hash !== '#about');
  byId('markets-link').classList.toggle('active', !walletVisible && currentPage === 'markets');
  byId('faq-link').classList.toggle('active', !walletVisible && currentPage === 'faq');
}
function showWallet() {
  if (!user) return;
  walletVisible = true;
  currentPage = 'home';
  history.pushState(null, '', '#wallet');
  render();
  window.scrollTo(0, 0);
}
function syncLocation() {
  walletVisible = location.hash === '#wallet' && !!user;
  currentPage = location.hash === '#markets' ? 'markets' : location.hash === '#faq' ? 'faq' : 'home';
  render();
  if (location.hash === '#about' && !walletVisible) byId('about').scrollIntoView();
  else if (currentPage !== 'home') window.scrollTo(0, 0);
}
document.querySelectorAll('[data-auth]').forEach(button => button.addEventListener('click', () => openAuth(button.dataset.auth)));
byId('close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
byId('switch-auth').addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = byId('submit-auth');
  submit.disabled = true;
  byId('form-error').textContent = '';
  try {
    const data = Object.fromEntries(new FormData(form));
    const result = await api(mode, data);
    user = result.user;
    dialog.close();
    form.reset();
    showWallet();
  } catch (error) {
    byId('form-error').textContent = error.message || 'Ошибка соединения.';
  } finally { submit.disabled = false; }
});
byId('open-wallet').addEventListener('click', showWallet);
byId('hero-wallet').addEventListener('click', showWallet);
byId('logout').addEventListener('click', async () => {
  try {
    await api('logout', {});
    user = null;
    walletVisible = false;
    history.pushState(null, '', staticMode ? location.pathname : '/');
    render();
    window.scrollTo(0, 0);
  } catch { alert('Не удалось выйти. Проверьте соединение и повторите попытку.'); }
});
for (const id of ['home-link', 'about-link', 'markets-link', 'faq-link', 'brand']) {
  byId(id).addEventListener('click', event => {
    event.preventDefault();
    const about = id === 'about-link';
    const markets = id === 'markets-link';
    const faq = id === 'faq-link';
    walletVisible = false;
    currentPage = markets ? 'markets' : faq ? 'faq' : 'home';
    const fragment = about ? '#about' : markets ? '#markets' : faq ? '#faq' : '';
    history.pushState(null, '', fragment || (staticMode ? location.pathname : '/'));
    render();
    if (about) byId('about').scrollIntoView({ behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: currentPage === 'home' ? 'smooth' : 'instant' });
  });
}
window.addEventListener('popstate', syncLocation);
window.addEventListener('hashchange', syncLocation);
api('me').then(result => { user = result.user; syncLocation(); }).catch(() => render());
