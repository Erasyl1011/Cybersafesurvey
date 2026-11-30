const supported = ['kk','ru','en'];
let dictionary = {};
let current = 'en';

export function detectLanguage() {
  const saved = localStorage.getItem('cybersafe_language');
  if (supported.includes(saved)) return saved;
  const browser = (navigator.language || 'en').toLowerCase();
  return browser.startsWith('kk') ? 'kk' : browser.startsWith('ru') ? 'ru' : 'en';
}

export async function setLanguage(language) {
  current = supported.includes(language) ? language : 'en';
  const response = await fetch(`./i18n/${current}.json`);
  if (!response.ok) throw new Error('Translation file could not be loaded.');
  dictionary = await response.json();
  localStorage.setItem('cybersafe_language', current);
  document.documentElement.lang = current;
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(node => { node.setAttribute('aria-label', t(node.dataset.i18nAria)); });
  document.title = t('meta.title');
}

export function language() { return current; }
export function t(path) {
  return path.split('.').reduce((value, part) => value?.[part], dictionary) ?? path;
}
export function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
