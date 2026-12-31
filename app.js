const byId = id => document.getElementById(id);
const dialog = byId('auth-dialog');
const form = byId('auth-form');
let mode = 'login';
let user = null;
let walletVisible = false;
let currentPage = 'home';
const staticMode = location.hostname.endsWith('.github.io') || location.port === '8000' || location.protocol === 'file:';
const accountsKey = 'spirit_coin_demo_accounts_v1';
const sessionKey = 'spirit_coin_demo_session_v1';
const walletKey = 'spirit_coin_demo_wallet_v1';
const themeKey = 'spirit_coin_demo_theme_v1';
const mobilePreviewKey = 'spirit_coin_mobile_preview_v1';
document.body.dataset.theme = localStorage.getItem(themeKey) || 'light';
document.body.classList.toggle('mobile-preview', localStorage.getItem(mobilePreviewKey) === 'on');
const demoPrices = { BTC: 65000, ETH: 3200, USDT: 1 };
const demoAssets = [
  { code: 'BTC', name: 'Bitcoin', icon: '₿', className: 'btc', unit: 'BTC' },
  { code: 'ETH', name: 'Ethereum', icon: '◆', className: 'eth', unit: 'ETH' },
  { code: 'USDT', name: 'Tether', icon: '₮', className: 'usdt', unit: 'USDT' }
];
let operationMode = 'deposit';

const snowLayer = document.createElement('div');
snowLayer.className = 'snow-layer';
snowLayer.setAttribute('aria-hidden', 'true');
const snowCount = window.matchMedia('(max-width: 650px)').matches ? 32 : 58;
for (let index = 0; index < snowCount; index += 1) {
  const flake = document.createElement('span');
  flake.className = 'snowflake';
  flake.textContent = index % 5 === 0 ? '✧' : '❄';
  flake.style.left = `${(index * 37 + 9) % 100}%`;
  flake.style.setProperty('--flake-size', `${12 + (index % 5) * 3}px`);
  flake.style.setProperty('--flake-drift', `${(index % 2 ? 1 : -1) * (25 + index % 6 * 11)}px`);
  flake.style.setProperty('--flake-duration', `${10 + index % 10}s`);
  flake.style.animationDelay = `${-(index % 19)}s`;
  flake.style.opacity = `${0.58 + (index % 5) * 0.08}`;
  snowLayer.append(flake);
}
document.body.append(snowLayer);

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
  if (staticMode) byId('dashboard-notice').textContent = 'Это демонстрация: профиль и тестовая история хранятся только в этом браузере. Балансы и операции не подключены к блокчейну.';
  if (user && walletVisible) renderWallet();
  byId('about-link').classList.toggle('active', !walletVisible && currentPage === 'home' && location.hash === '#about');
  byId('home-link').classList.toggle('active', !walletVisible && currentPage === 'home' && location.hash !== '#about');
  byId('markets-link').classList.toggle('active', !walletVisible && currentPage === 'markets');
  byId('faq-link').classList.toggle('active', !walletVisible && currentPage === 'faq');
}
function readWallet() {
  if (!user) return { balances: { BTC: 0.012, ETH: 0.35, USDT: 1200 }, transactions: [] };
  const all = JSON.parse(localStorage.getItem(walletKey) || '{}');
  if (!all[user.email]) {
    all[user.email] = { balances: { BTC: 0.012, ETH: 0.35, USDT: 1200 }, transactions: [] };
    localStorage.setItem(walletKey, JSON.stringify(all));
  }
  return all[user.email];
}
function saveWallet(data) {
  const all = JSON.parse(localStorage.getItem(walletKey) || '{}');
  all[user.email] = data;
  localStorage.setItem(walletKey, JSON.stringify(all));
}
function formatAmount(value, digits = 6) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
}
function renderWallet() {
  const data = readWallet();
  const assetList = byId('asset-list');
  assetList.replaceChildren();
  let total = 0;
  for (const asset of demoAssets) {
    const amount = Number(data.balances[asset.code] || 0);
    total += amount * demoPrices[asset.code];
    const row = document.createElement('div');
    row.className = 'asset';
    row.innerHTML = `<span class="asset-icon ${asset.className}">${asset.icon}</span><strong>${asset.name}</strong><span>${formatAmount(amount)} ${asset.unit}</span>`;
    assetList.append(row);
  }
  byId('total-balance').textContent = '$' + total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const history = byId('transactions');
  history.replaceChildren();
  if (!data.transactions.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-history';
    empty.textContent = 'Пока нет демоопераций. Пополните условный баланс, чтобы посмотреть, как выглядит история.';
    history.append(empty);
  } else {
    for (const item of [...data.transactions].reverse()) {
      const row = document.createElement('div');
      row.className = 'transaction';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.type === 'deposit' ? 'Демо-пополнение' : 'Демо-отправка';
      const meta = document.createElement('small');
      meta.textContent = `${item.date} · ${item.recipient || 'Тестовая запись'}`;
      info.append(title, meta);
      const amount = document.createElement('strong');
      amount.className = item.type === 'deposit' ? 'amount-positive' : 'amount-negative';
      amount.textContent = `${item.type === 'deposit' ? '+' : '−'}${formatAmount(item.amount)} ${item.asset}`;
      row.append(info, amount);
      history.append(row);
    }
  }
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
function updateThemeButtons() {
  const dark = document.body.dataset.theme === 'dark';
  ['theme-toggle', 'theme-toggle-user'].forEach(id => {
    const button = byId(id);
    button.innerHTML = dark
      ? '<svg class="theme-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
      : '<svg class="theme-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.5A8.5 8.5 0 0 1 8.5 3.8 8.8 8.8 0 1 0 20.2 15.5Z"/><path d="M16 3v3m-1.5-1.5h3M20 8v2m-1-1h2"/></svg>';
    button.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
    button.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
    button.setAttribute('aria-pressed', String(dark));
  });
}
function setTheme(dark) {
  document.body.dataset.theme = dark ? 'dark' : 'light';
  localStorage.setItem(themeKey, dark ? 'dark' : 'light');
  updateThemeButtons();
  const activePeriod = document.querySelector('.period-button.active');
  if (activePeriod) activePeriod.click();
}
['theme-toggle', 'theme-toggle-user'].forEach(id => byId(id).addEventListener('click', () => setTheme(document.body.dataset.theme !== 'dark')));
updateThemeButtons();
const previewToggle = byId('mobile-preview-toggle');
function updatePreviewButton() {
  const active = document.body.classList.contains('mobile-preview');
  previewToggle.textContent = active ? 'Показать версию для ПК' : 'Предпросмотр мобильной версии';
  previewToggle.setAttribute('aria-pressed', String(active));
}
previewToggle.addEventListener('click', () => {
  document.body.classList.toggle('mobile-preview');
  localStorage.setItem(mobilePreviewKey, document.body.classList.contains('mobile-preview') ? 'on' : 'off');
  updatePreviewButton();
});
updatePreviewButton();
byId('close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
byId('switch-auth').addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
document.querySelector('.password-toggle').addEventListener('click', event => {
  const input = form.elements.password;
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  event.currentTarget.textContent = visible ? 'Скрыть' : 'Показать';
  event.currentTarget.setAttribute('aria-label', visible ? 'Скрыть пароль' : 'Показать пароль');
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = byId('submit-auth');
  submit.disabled = true;
  byId('form-error').textContent = '';
  try {
    const data = Object.fromEntries(new FormData(form));
    if (mode === 'register' && String(data.name || '').trim().length < 2) throw new Error('Имя должно содержать хотя бы 2 символа.');
    const result = await api(mode, data);
    user = result.user;
    dialog.close();
    form.reset();
    showWallet();
  } catch (error) {
    byId('form-error').textContent = error.message || 'Ошибка соединения.';
  } finally { submit.disabled = false; }
});
const operationDialog = byId('operation-dialog');
const operationForm = byId('operation-form');
document.querySelectorAll('[data-wallet-action]').forEach(button => button.addEventListener('click', () => {
  operationMode = button.dataset.walletAction;
  byId('operation-title').textContent = operationMode === 'deposit' ? 'Демо-пополнение' : 'Демо-отправка';
  byId('operation-description').textContent = operationMode === 'deposit'
    ? 'Добавьте условные монеты к своему демобалансу.'
    : 'Вычтите условные монеты и добавьте тестовую запись в историю.';
  byId('recipient-field').hidden = operationMode !== 'send';
  operationForm.elements.recipient.required = operationMode === 'send';
  byId('operation-error').textContent = '';
  operationForm.reset();
  operationDialog.showModal();
  operationForm.elements.amount.focus();
}));
byId('close-operation').addEventListener('click', () => operationDialog.close());
operationDialog.addEventListener('click', event => { if (event.target === operationDialog) operationDialog.close(); });
operationForm.addEventListener('submit', event => {
  event.preventDefault();
  const amount = Number(operationForm.elements.amount.value);
  const asset = operationForm.elements.asset.value;
  const error = byId('operation-error');
  error.textContent = '';
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) { error.textContent = 'Укажите положительное количество до 1 000 000 000.'; return; }
  const data = readWallet();
  const balance = Number(data.balances[asset] || 0);
  if (operationMode === 'send' && amount > balance) { error.textContent = 'На демобалансе недостаточно условных средств.'; return; }
  data.balances[asset] = balance + (operationMode === 'deposit' ? amount : -amount);
  data.transactions.push({ type: operationMode, asset, amount, recipient: operationMode === 'send' ? operationForm.elements.recipient.value.trim() : '', date: new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' }).format(new Date()) });
  saveWallet(data);
  operationDialog.close();
  renderWallet();
});
byId('clear-history').addEventListener('click', () => {
  if (!user) return;
  const data = readWallet();
  data.transactions = [];
  saveWallet(data);
  renderWallet();
});
document.querySelectorAll('.period-button').forEach(button => button.addEventListener('click', () => {
  const period = { interval: button.dataset.interval, range: button.dataset.range };
  document.querySelectorAll('.period-button').forEach(item => {
    const active = item === button;
    item.classList.toggle('active', active);
    item.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('.tradingview-widget-container').forEach(container => {
    const slot = container.closest('.tradingview-slot');
    const oldScript = container.querySelector('script');
    let symbol = 'KRAKEN:USDTUSD';
    try { symbol = JSON.parse(oldScript.textContent).symbol; } catch {}
    container.remove();
    slot.innerHTML = '<div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:calc(100% - 32px);width:100%"></div></div>';
    const fresh = slot.firstElementChild;
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    script.textContent = JSON.stringify({ autosize: true, symbol, interval: period.interval, range: period.range, timezone: 'Etc/UTC', theme: document.body.dataset.theme || 'light', style: '1', locale: 'ru', enable_publishing: false, allow_symbol_change: false, calendar: false, support_host: 'https://www.tradingview.com' });
    fresh.append(script);
  });
  byId('chart-updated').textContent = `Период: ${button.textContent} · графики TradingView`;
}));
async function updateQuotes() {
  const nodes = [...document.querySelectorAll('[data-quote]')];
  try {
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=tether,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('quote request failed');
    const quotes = await response.json();
    const symbols = { tether: 'USDT', bitcoin: 'BTC', ethereum: 'ETH' };
    for (const node of nodes) {
      const quote = quotes[node.dataset.quote];
      if (!quote || !Number.isFinite(quote.usd)) throw new Error('quote missing');
      const change = Number(quote.usd_24h_change);
      node.replaceChildren();
      const price = document.createElement('strong');
      price.textContent = `$${quote.usd.toLocaleString('en-US', { maximumFractionDigits: quote.usd >= 100 ? 2 : 5 })}`;
      const movement = document.createElement('span');
      movement.className = Number.isFinite(change) && change < 0 ? 'quote-down' : 'quote-up';
      movement.textContent = Number.isFinite(change) ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}% за 24 ч.` : 'Изменение за 24 ч. недоступно';
      node.append(price, movement);
      node.setAttribute('aria-label', `${symbols[node.dataset.quote]}: ${price.textContent}, ${movement.textContent}`);
    }
  } catch {
    nodes.forEach(node => { node.textContent = 'Справочная цена временно недоступна'; });
  }
}
updateQuotes();
setInterval(updateQuotes, 60000);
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
