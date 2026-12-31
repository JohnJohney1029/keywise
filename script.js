(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const output = $('passwordOutput'), slider = $('lengthSlider');
  const lengthValue = $('lengthValue'), strengthText = $('strengthText');
  const strengthFill = $('strengthFill'), errorMessage = $('errorMessage');
  const copyButton = $('copyButton'), copyLabel = $('copyLabel');
  const sets = {
    uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lowercase: 'abcdefghijklmnopqrstuvwxyz',
    numbers: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.?/|~'
  };
  let visible = true;

  // Cryptographically secure random selection using the browser Web Crypto API.
  function secureIndex(max) {
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error('A secure browser is required to generate passwords.');
    const range = 0x100000000, limit = range - (range % max), value = new Uint32Array(1);
    do { window.crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % max;
  }
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = secureIndex(i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  function selectedSets() {
    let active = Object.keys(sets).filter(key => $(key).checked).map(key => sets[key]);
    if ($('excludeSimilar').checked) active = active.map(chars => chars.replace(/[Il1O0]/g, ''));
    if ($('easyToRead').checked) active = active.map(chars => chars.replace(/[{}\[\]()\/\\;:,.<>]/g, ''));
    return active.filter(Boolean);
  }
  function updateStrength(password, poolSize) {
    const entropy = password.length * Math.log2(Math.max(poolSize, 1));
    let level = 'Weak', width = '25%', color = '#e35b67';
    if (entropy >= 100) { level = 'Strong'; width = '100%'; color = '#20a878'; }
    else if (entropy >= 70) { level = 'Good'; width = '75%'; color = '#53b58b'; }
    else if (entropy >= 45) { level = 'Fair'; width = '50%'; color = '#e0a23c'; }
    strengthText.textContent = level;
    strengthText.style.color = color;
    strengthFill.style.width = width;
    strengthFill.style.background = color;
  }
  function generate() {
    errorMessage.textContent = '';
    const activeSets = selectedSets();
    if (!activeSets.length) {
      errorMessage.textContent = 'Please select at least one character type.';
      output.value = ''; updateStrength('', 1); return;
    }
    const length = Number(slider.value), pool = [...new Set(activeSets.join(''))];
    if (length < activeSets.length) {
      errorMessage.textContent = 'Password length must be at least the number of selected character types.'; return;
    }
    try {
      const chars = activeSets.map(set => set[secureIndex(set.length)]);
      while (chars.length < length) chars.push(pool[secureIndex(pool.length)]);
      output.value = shuffle(chars).join('');
      output.type = visible ? 'text' : 'password';
      updateStrength(output.value, pool.length);
      copyLabel.textContent = 'Copy password';
    } catch (error) { errorMessage.textContent = error.message; }
  }
  slider.addEventListener('input', () => { lengthValue.value = slider.value; lengthValue.textContent = slider.value; generate(); });
  ['uppercase', 'lowercase', 'numbers', 'symbols', 'excludeSimilar', 'easyToRead'].forEach(id => $(id).addEventListener('change', generate));
  $('generateButton').addEventListener('click', generate);
  $('toggleVisibility').addEventListener('click', () => {
    visible = !visible; output.type = visible ? 'text' : 'password';
    $('toggleVisibility').setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  });
  copyButton.addEventListener('click', async () => {
    if (!output.value) return;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(output.value);
      else {
        output.type = 'text'; output.select();
        if (!document.execCommand('copy')) throw new Error('Copy failed');
        output.setSelectionRange(0, 0); output.type = visible ? 'text' : 'password';
      }
      copyLabel.textContent = 'Copied!';
      // Save the copied password to the backend and to a local fallback list.
      saveHistory(output.value);
      setTimeout(() => { copyLabel.textContent = 'Copy password'; }, 1600);
    } catch (_) {
      copyLabel.textContent = 'Select to copy'; output.type = 'text'; output.focus(); output.select();
    }
  });
  // Copy Password History: show all passwords that were copied.
  const HISTORY_KEY = 'keywise_copy_history';
  const dashboardOverlay = $('dashboardOverlay'), dashboardList = $('dashboardList');
  function readLocalHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch (_) { return []; }
  }
  function saveHistory(password) {
    const entry = { password, savedAt: new Date().toISOString() };
    try {
      const list = readLocalHistory();
      list.unshift(entry);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 200)));
    } catch (_) {}
    fetch('/api/save-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
      keepalive: true
    }).catch(() => {});
  }
  async function loadDashboard() {
    dashboardList.textContent = '';
    const loading = document.createElement('p');
    loading.className = 'dashboard-empty';
    loading.textContent = 'Loading...';
    dashboardList.appendChild(loading);
    let items = null;
    try {
      const response = await fetch('/api/passwords', { cache: 'no-store' });
      if (!response.ok) throw new Error('Failed');
      items = await response.json();
    } catch (_) {
      items = null;
    }
    if (items === null) items = readLocalHistory();
    dashboardList.textContent = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'dashboard-empty';
      empty.textContent = 'No copied passwords yet.';
      dashboardList.appendChild(empty);
      return;
    }
    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'dashboard-item';
      const pwd = document.createElement('code');
      pwd.className = 'dashboard-password';
      pwd.textContent = item.password;
      const time = document.createElement('small');
      time.className = 'dashboard-time';
      time.textContent = item.savedAt ? new Date(item.savedAt).toLocaleString() : '';
      const profileWrap = document.createElement('label');
      profileWrap.className = 'dashboard-profile';
      const profileInput = document.createElement('input');
      profileInput.type = 'text';
      profileInput.placeholder = 'Profile name / number';
      profileInput.maxLength = 60;
      profileInput.value = item.profile || '';
      profileInput.setAttribute('aria-label', 'Profile name or number');
      profileInput.addEventListener('change', () => updateHistoryProfile(item, profileInput.value.trim()));
      profileWrap.appendChild(profileInput);
      const copy = document.createElement('button');
      copy.className = 'dashboard-copy';
      copy.type = 'button';
      copy.setAttribute('aria-label', 'Copy password again');
      copy.title = 'Copy';
      copy.textContent = '📋';
      copy.addEventListener('click', () => copyHistoryItem(item, copy));
      const del = document.createElement('button');
      del.className = 'dashboard-delete';
      del.type = 'button';
      del.setAttribute('aria-label', 'Delete password');
      del.title = 'Delete';
      del.textContent = '🗑';
      del.addEventListener('click', () => deleteHistoryItem(item));
      row.append(pwd, time, profileWrap, copy, del);
      dashboardList.appendChild(row);
    });
  }
  async function copyHistoryItem(item, button) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(item.password);
      else {
        const helper = document.createElement('textarea');
        helper.value = item.password;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(helper);
        if (!ok) throw new Error('Copy failed');
      }
      button.textContent = '✓';
      button.title = 'Copied';
      setTimeout(() => { button.textContent = '📋'; button.title = 'Copy'; }, 1200);
    } catch (_) {
      button.textContent = '✕';
      button.title = 'Copy failed';
      setTimeout(() => { button.textContent = '📋'; button.title = 'Copy'; }, 1200);
    }
  }
  async function updateHistoryProfile(item, profile) {
    item.profile = profile;
    try {
      const list = readLocalHistory();
      const index = list.findIndex(entry => entry.password === item.password && entry.savedAt === item.savedAt);
      if (index !== -1) {
        list[index].profile = profile;
        localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      }
    } catch (_) {}
    try {
      await fetch('/api/passwords', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: item.password, savedAt: item.savedAt, profile })
      });
    } catch (_) {}
  }
  async function deleteHistoryItem(item) {
    try {
      const list = readLocalHistory();
      const index = list.findIndex(entry => entry.password === item.password && entry.savedAt === item.savedAt);
      if (index !== -1) {
        list.splice(index, 1);
        localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
      }
    } catch (_) {}
    try {
      await fetch('/api/passwords', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: item.password, savedAt: item.savedAt })
      });
    } catch (_) {}
    loadDashboard();
  }
  function openDashboard() {
    dashboardOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
    loadDashboard();
  }
  function closeDashboard() {
    dashboardOverlay.hidden = true;
    document.body.style.overflow = '';
  }
  $('dashboardButton').addEventListener('click', openDashboard);
  $('dashboardClose').addEventListener('click', closeDashboard);
  dashboardOverlay.addEventListener('click', event => { if (event.target === dashboardOverlay) closeDashboard(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dashboardOverlay.hidden) closeDashboard(); });

  // Dark / light theme toggle.
  const THEME_KEY = 'keywise_theme';
  const themeToggle = $('themeToggle');
  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeToggle.textContent = dark ? '☀️' : '🌙';
    themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#14131d' : '#ffffff');
  }
  let theme = 'light';
  try { theme = localStorage.getItem(THEME_KEY) || 'light'; } catch (_) {}
  applyTheme(theme);
  themeToggle.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
  });

  $('year').textContent = new Date().getFullYear();
  generate();
})();
