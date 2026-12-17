import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeAnalytics } from '../src/lib/analytics.ts';

const key = 'vakantievibes-analytics-opt-out';
const labels = { enable: 'Enable', disable: 'Disable', storageError: 'Storage error', preview: 'Preview' };

function setup({ optedOut = false, production = true, origin = 'https://vakantievibes.be', storageError = false } = {}) {
  const values = new Map(optedOut ? [[key, '1']] : []);
  const listeners = {};
  const button = {
    hidden: false,
    textContent: '',
    addEventListener(name, callback) { listeners[name] = callback; },
  };
  const status = { textContent: '' };
  const settings = {
    hidden: true,
    querySelector(selector) {
      return selector === '[data-analytics-toggle]' ? button : status;
    },
  };
  const scripts = [];
  let reloads = 0;
  const window = {
    location: { origin, pathname: '/plek/', reload() { reloads++; } },
    get localStorage() {
      if (storageError) throw new Error('Storage unavailable');
      return {
        getItem(name) { return values.get(name) ?? null; },
        setItem(name, value) { values.set(name, value); },
        removeItem(name) { values.delete(name); },
      };
    },
    addEventListener(name, callback) { listeners[name] = callback; },
  };
  const document = {
    referrer: 'https://example.com/sensitive?token=secret#fragment',
    querySelector() { return settings; },
    createElement() { return { addEventListener() {} }; },
    head: { append(script) { scripts.push(script); } },
  };
  initializeAnalytics({ window, document, production, trackerUrl: 'https://analytics.example/', siteId: 2, labels });
  return { window, button, status, settings, scripts, listeners, values, reloads: () => reloads };
}

test('starts a cookieless pageview with sanitized page and referrer URLs', () => {
  const result = setup();
  assert.deepEqual(result.window._paq, [
    ['disableCookies'],
    ['setTrackerUrl', 'https://analytics.example/matomo.php'],
    ['setSiteId', 2],
    ['setCustomUrl', 'https://vakantievibes.be/plek/'],
    ['setReferrerUrl', 'https://example.com'],
    ['trackPageView'],
  ]);
  assert.equal(result.scripts.length, 1);
  assert.equal(result.scripts[0].src, 'https://analytics.example/matomo.js');
  assert.equal(result.button.textContent, labels.disable);
});

test('persists opt-out, respects it after reload, and allows re-enabling', () => {
  const enabled = setup();
  enabled.listeners.click();
  assert.equal(enabled.values.get(key), '1');
  assert.equal(enabled.reloads(), 1);

  const disabled = setup({ optedOut: true });
  assert.equal(disabled.scripts.length, 0);
  assert.equal(disabled.window._paq, undefined);
  assert.equal(disabled.button.textContent, labels.enable);
  disabled.listeners.click();
  assert.equal(disabled.values.has(key), false);
  assert.equal(disabled.reloads(), 1);
  disabled.listeners.storage({ key });
  assert.equal(disabled.reloads(), 2);
});

test('does not track previews or when local storage is unavailable', () => {
  for (const options of [{ production: false }, { origin: 'https://preview.example' }]) {
    const result = setup(options);
    assert.equal(result.scripts.length, 0);
    assert.equal(result.status.textContent, labels.preview);
  }
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = setup({ storageError: true });
    assert.equal(result.scripts.length, 0);
    assert.equal(result.button.hidden, true);
    assert.equal(result.status.textContent, labels.storageError);
  } finally {
    console.error = originalError;
  }
});
