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
      setTimeout(() => { copyLabel.textContent = 'Copy password'; }, 1600);
    } catch (_) {
      copyLabel.textContent = 'Select to copy'; output.type = 'text'; output.focus(); output.select();
    }
  });
  $('year').textContent = new Date().getFullYear();
  generate();
})();
