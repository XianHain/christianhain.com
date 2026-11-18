import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const nowScript = readFileSync(new URL('../src/_scripts/now.mjs', import.meta.url), 'utf8');

function initializeNow({ pageName = 'now', viewportWidth = 1200, readyState = 'loading', firstItem = {} } = {}) {
  const listeners = new Map();
  const scrollCalls = [];
  const itemScrollCalls = [];
  const window = {
    history: { scrollRestoration: 'auto' },
    addEventListener(eventName, listener) {
      const eventListeners = listeners.get(eventName) || [];
      eventListeners.push(listener);
      listeners.set(eventName, eventListeners);
    },
    matchMedia() {
      return { matches: viewportWidth >= 769 };
    },
    scrollTo(...args) {
      scrollCalls.push(args);
    },
    xian: {},
  };
  if (firstItem) {
    firstItem.scrollIntoView = (options) => itemScrollCalls.push(options);
  }

  const document = {
    body: { dataset: { pagename: pageName } },
    readyState,
    querySelector(selector) {
      assert.equal(selector, '.now-gallery__item');
      return firstItem;
    },
  };
  const context = { document, window, xian: window.xian };
  runInNewContext(nowScript, context);

  return {
    document,
    itemScrollCalls,
    listeners,
    scrollCalls,
    window,
    showPage() {
      for (const listener of listeners.get('pageshow') || []) {
        listener();
      }
    },
  };
}

test('resets to and centers the first item on desktop pageshow', () => {
  const { itemScrollCalls, scrollCalls, window, showPage } = initializeNow();

  assert.equal(window.history.scrollRestoration, 'manual');
  assert.deepEqual(scrollCalls, []);
  showPage();
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.deepEqual(JSON.parse(JSON.stringify(itemScrollCalls)), [{
    block: 'nearest',
    inline: 'center',
    behavior: 'instant',
  }]);
});

test('resets the window without centering an item on mobile pageshow', () => {
  const { itemScrollCalls, scrollCalls, showPage } = initializeNow({ viewportWidth: 390 });

  showPage();
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.deepEqual(itemScrollCalls, []);
});

test('resets safely when the gallery has no first item', () => {
  const { itemScrollCalls, scrollCalls, showPage } = initializeNow({ firstItem: null });

  assert.doesNotThrow(showPage);
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.deepEqual(itemScrollCalls, []);
});

test('resets immediately when initialized after the page is complete', () => {
  const { itemScrollCalls, scrollCalls, window } = initializeNow({ readyState: 'complete' });

  assert.equal(window.history.scrollRestoration, 'manual');
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.equal(itemScrollCalls.length, 1);
});

test('does not alter scroll restoration or add listeners on other pages', () => {
  const { listeners, window } = initializeNow({ pageName: 'homepage', readyState: 'complete' });

  assert.equal(window.history.scrollRestoration, 'auto');
  assert.equal(listeners.size, 0);
});

test('repeated init does not add duplicate pageshow listeners', () => {
  const { itemScrollCalls, listeners, scrollCalls, window, showPage } = initializeNow();

  window.xian.now.init();
  assert.equal(listeners.get('pageshow').length, 1);
  showPage();
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.equal(itemScrollCalls.length, 1);
});