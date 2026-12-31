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
const garlandTargets = [document.querySelector('.site-header'), document.querySelector('.hero-art'), document.querySelector('.about'), byId('markets'), byId('faq'), byId('dashboard'), document.querySelector('.footer')].filter(Boolean);
for (const target of garlandTargets) {
  const garland = document.createElement('div'); garland.className = 'garland'; garland.setAttribute('aria-hidden','true');
  for (let i=0;i<21;i++) {
    const bulb=document.createElement('i'); bulb.className='garland-bulb';
    bulb.style.left=`${i*5}%`; bulb.style.setProperty('--blink-delay',`${-((i*137)%1500)}ms`); bulb.style.setProperty('--blink-speed',`${650+(i*173)%950}ms`); bulb.style.setProperty('--bulb-color',['#ffcf60','#ef6259','#73e4d4','#fff0ad'][i%4]);
    garland.append(bulb);
  }
  target.append(garland);
}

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
async function createChristmasTree3d() {
  const wrap = byId('tree3d-canvas')?.parentElement;
  const canvas = byId('tree3d-canvas');
  if (!canvas) return;
  try {
    const THREE = await import('./vendor/three.module.min.js');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(wrap.clientWidth, wrap.clientHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, wrap.clientWidth / wrap.clientHeight, .1, 50);
    camera.position.set(6.6, 4.2, 8.2);
    camera.lookAt(0, 1.85, 0);
    scene.add(new THREE.HemisphereLight(0xe4f6ff, 0x233d2c, 2.2));
    const key = new THREE.DirectionalLight(0xffedc4, 4.5);
    key.position.set(-4, 8, 6); key.castShadow = true; scene.add(key);
    const rim = new THREE.PointLight(0x56c9d2, 18, 12); rim.position.set(4, 4, -3); scene.add(rim);
    const model = new THREE.Group(); model.scale.setScalar(.96); scene.add(model);
    let seed = 41; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const needleCanvas = document.createElement('canvas'); needleCanvas.width=128; needleCanvas.height=128;
    const needleCtx=needleCanvas.getContext('2d'); needleCtx.fillStyle='#26784e'; needleCtx.fillRect(0,0,128,128);
    for(let i=0;i<1400;i++){const x=rand()*128,y=rand()*128;needleCtx.strokeStyle=rand()>.5?'#57996c':'#104d34';needleCtx.globalAlpha=.12+rand()*.28;needleCtx.lineWidth=.5+rand();needleCtx.beginPath();needleCtx.moveTo(x,y);needleCtx.lineTo(x-3-rand()*5,y-2);needleCtx.stroke();} needleCtx.globalAlpha=1;
    const needleTexture=new THREE.CanvasTexture(needleCanvas); needleTexture.wrapS=needleTexture.wrapT=THREE.RepeatWrapping; needleTexture.colorSpace=THREE.SRGBColorSpace;
    const green = new THREE.MeshStandardMaterial({ color: 0xffffff, map:needleTexture, roughness: .88, flatShading: false });
    const deepGreen = new THREE.MeshStandardMaterial({ color: 0x0b4d34, roughness: .88, flatShading: true });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, .75, 12), new THREE.MeshStandardMaterial({ color: 0x80502f, roughness: 1 }));
    trunk.position.y = .38; trunk.castShadow = true; model.add(trunk);
    const tiers = [{ y: .75, h: 1.28, r: 1.12 }, { y: 1.55, h: 1.35, r: .91 }, { y: 2.35, h: 1.35, r: .69 }, { y: 3.12, h: 1.25, r: .47 }];
    for (const tier of tiers) {
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 24, 5), green);
      mesh.position.y = tier.y; mesh.castShadow = true; mesh.receiveShadow = true; model.add(mesh);
      const shadowCone = new THREE.Mesh(new THREE.ConeGeometry(tier.r * .99, tier.h * .98, 24, 3, true, Math.PI / 8, Math.PI), deepGreen);
      shadowCone.position.y = tier.y; shadowCone.rotation.y = Math.PI / 12; shadowCone.castShadow = true; model.add(shadowCone);
    }
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc94f, metalness: .8, roughness: .22, emissive: 0x6a3600, emissiveIntensity: .35 });
    const red = new THREE.MeshStandardMaterial({ color: 0xe34942, metalness: .22, roughness: .24 });
    const aqua = new THREE.MeshStandardMaterial({ color: 0x45d9ca, metalness: .5, roughness: .2, emissive: 0x064c46, emissiveIntensity: .22 });
    const ornamentMats = [gold, red, aqua];
    for (let i = 0; i < 34; i++) {
      const y = .68 + rand() * 2.95; const radius = (1 - (y - .68) / 3.5) * 1.12;
      const angle = rand() * Math.PI * 2; const r = radius * .9;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.075 + rand() * .045, 8, 6), ornamentMats[i % ornamentMats.length]);
      ball.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r); ball.castShadow = true; model.add(ball);
    }
    const lights = [0xffd76b, 0xf05e57, 0x65e5df];
    for (let row = 0; row < 5; row++) for (let j = 0; j < 18; j++) {
      const angle = j / 18 * Math.PI * 2 + row * .52; const y = .9 + row * .57;
      const radius = (1 - (y - .68) / 3.5) * 1.12 * .91;
      const lightColor=lights[(j+row)%3];
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 10), new THREE.MeshStandardMaterial({ color:lightColor, emissive:lightColor, emissiveIntensity:2.5, roughness:.18 }));
      bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius); model.add(bulb);
      if (j === 0 && row % 2 === 0) { const glow=new THREE.PointLight(lightColor,1.8,1.7); glow.position.copy(bulb.position); model.add(glow); }
    }
    const starShape = new THREE.Shape();
    const starPoints = [[0,.78],[.16,.22],[.62,.18],[.29,-.1],[.46,-.62],[0,-.34],[-.46,-.62],[-.29,-.1],[-.62,.18],[-.16,.22]];
    starPoints.forEach(([x,y],i) => { if (!i) starShape.moveTo(x,y); else starShape.lineTo(x,y); });
    starShape.closePath();
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: .18, bevelEnabled: true, bevelSegments: 1, bevelSize: .035, bevelThickness: .045 }), gold);
    star.rotation.set(0,0,0); star.position.set(0, 3.91, -.08); star.scale.setScalar(2/3); star.castShadow = true; model.add(star);
    const starGem = new THREE.Mesh(new THREE.SphereGeometry(.105, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff0a3, emissive: 0xb86a08, emissiveIntensity: .65, metalness: .8, roughness: .18 }));
    starGem.position.set(0, 3.91, .13); starGem.scale.setScalar(2/3); model.add(starGem);
    const boxMats = [red, new THREE.MeshStandardMaterial({ color: 0x168e8a, metalness: .28, roughness: .3 }), new THREE.MeshStandardMaterial({ color: 0xa82e38, roughness: .32 }), new THREE.MeshStandardMaterial({ color: 0xd9a94c, metalness: .45, roughness: .35 })];
    const gifts = [[-.65,.32,.72,.72,.62],[.25,.25,.82,.55,.72],[.9,.26,.45,.52,.5],[-.12,.28,.48,.42,.48],[.55,.62,.48,.42,.4],[-1.12,.25,-.2,.42,.48],[1.13,.3,-.25,.58,.55],[-.5,.25,-.78,.52,.5],[.45,.25,-.9,.4,.45]];
    gifts.forEach(([x,y,z,w,h,d],i) => {
      const box = new THREE.Group(); box.position.set(x,y,z);
      const mat = boxMats[i % boxMats.length];
      const body = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); body.castShadow = true; body.receiveShadow = true; box.add(body);
      const ribbon = new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffdc7b : 0xf3e3bc, metalness:.35, roughness:.3 });
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(w + .012,.06,d + .012), ribbon); box.add(band1);
      const band2 = new THREE.Mesh(new THREE.BoxGeometry(.07,h + .012,d + .014), ribbon); box.add(band2);
      const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(.11,.035,48,8,2,3), ribbon); bow.position.y = h / 2 + .09; bow.scale.set(1,.55,.8); box.add(bow);
      model.add(box);
    });
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.55, .12, 48), new THREE.MeshStandardMaterial({ color: 0x35b9b5, metalness:.62, roughness:.24 }));
    platter.position.y = .03; platter.receiveShadow = true; platter.castShadow = true; model.add(platter);
    const resize = () => { const w = wrap.clientWidth; const h = wrap.clientHeight; if (!w || !h) return; renderer.setSize(w,h,false); camera.aspect = w/h; camera.updateProjectionMatrix(); };
    new ResizeObserver(resize).observe(wrap);
    wrap.classList.add('ready');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = () => { if (!still) model.rotation.y += .005; renderer.render(scene,camera); requestAnimationFrame(animate); };
    animate();
  } catch (error) {
    byId('tree3d-status').textContent = 'Для 3D нужен доступ к библиотеке Three.js';
    console.warn('3D tree could not load', error);
  }
}
createChristmasTree3d();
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
