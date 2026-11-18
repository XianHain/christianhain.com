import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const nowScript = readFileSync(new URL('../src/_scripts/now.mjs', import.meta.url), 'utf8');

function initializeNow({
  pageName = 'now',
  viewportWidth = 1200,
  readyState = 'loading',
  firstItem = {},
  images = [],
  intersectionObserver = true,
} = {}) {
  const listeners = new Map();
  const documentListeners = new Map();
  const scrollCalls = [];
  const itemScrollCalls = [];
  const analyticsEvents = [];
  const observers = [];
  let currentTime = 0;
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
    posthog: {
      capture(...args) {
        analyticsEvents.push(['posthog', ...args]);
      },
    },
    gtag(...args) {
      analyticsEvents.push(['gtag', ...args]);
    },
    xian: {},
  };
  if (firstItem) {
    firstItem.scrollIntoView = (options) => itemScrollCalls.push(options);
  }

  const document = {
    body: { dataset: { pagename: pageName } },
    readyState,
    visibilityState: 'visible',
    addEventListener(eventName, listener) {
      const eventListeners = documentListeners.get(eventName) || [];
      eventListeners.push(listener);
      documentListeners.set(eventName, eventListeners);
    },
    querySelector(selector) {
      assert.equal(selector, '.now-gallery__item');
      return firstItem;
    },
    querySelectorAll(selector) {
      assert.equal(selector, '[data-now-image-id]');
      return images;
    },
  };
  class TestIntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.observedImages = [];
      observers.push(this);
    }

    observe(image) {
      this.observedImages.push(image);
    }

    trigger(entries) {
      this.callback(entries);
    }
  }
  const context = {
    document,
    window,
    xian: window.xian,
    performance: { now: () => currentTime },
    IntersectionObserver: intersectionObserver ? TestIntersectionObserver : undefined,
  };
  runInNewContext(nowScript, context);

  return {
    document,
    documentListeners,
    itemScrollCalls,
    listeners,
    observers,
    scrollCalls,
    window,
    analyticsEvents,
    setTime(time) {
      currentTime = time;
    },
    fireDocumentEvent(eventName) {
      for (const listener of documentListeners.get(eventName) || []) {
        listener();
      }
    },
    fireWindowEvent(eventName) {
      for (const listener of listeners.get(eventName) || []) {
        listener();
      }
    },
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
  const { documentListeners, itemScrollCalls, listeners, observers, scrollCalls, window, showPage } = initializeNow();

  window.xian.now.init();
  assert.equal(listeners.get('pageshow').length, 1);
  assert.equal(listeners.get('visibilitychange').length, 1);
  assert.equal(listeners.get('pagehide').length, 1);
  assert.equal(documentListeners.get('DOMContentLoaded').length, 1);
  assert.equal(observers.length, 1);
  showPage();
  assert.deepEqual(scrollCalls, [[0, 0]]);
  assert.equal(itemScrollCalls.length, 1);
});

test('observes images after DOMContentLoaded and tracks viewing and duration', () => {
  const image = {
    getAttribute(name) {
      return {
        'data-now-image-id': 'image-1',
        'data-now-image-alt': 'A landscape',
      }[name];
    },
  };
  const { analyticsEvents, documentListeners, observers, fireDocumentEvent, setTime } = initializeNow({ images: [image] });

  assert.equal(observers.length, 1);
  assert.equal(observers[0].options.threshold, 0.5);
  assert.deepEqual(observers[0].observedImages, []);
  fireDocumentEvent('DOMContentLoaded');
  assert.deepEqual(observers[0].observedImages, [image]);
  assert.equal(documentListeners.get('DOMContentLoaded').length, 1);

  setTime(1000);
  observers[0].trigger([{ target: image, isIntersecting: true }]);
  setTime(1800);
  observers[0].trigger([{ target: image, isIntersecting: false }]);
  setTime(2000);
  observers[0].trigger([{ target: image, isIntersecting: true }]);
  setTime(2200);
  observers[0].trigger([{ target: image, isIntersecting: false }]);

  const captured = analyticsEvents.map(([provider, first, second, third]) => [
    provider,
    provider === 'gtag' ? second : first,
    JSON.parse(JSON.stringify(provider === 'gtag' ? third : second)),
  ]);
  assert.deepEqual(captured, [
    ['posthog', 'Now Image Viewed', { image_id: 'image-1', image_alt: 'A landscape' }],
    ['gtag', 'Now Image Viewed', { image_id: 'image-1', image_alt: 'A landscape' }],
    ['posthog', 'Now Image View Duration', { image_id: 'image-1', image_alt: 'A landscape', duration_seconds: 0.8 }],
    ['gtag', 'Now Image View Duration', { image_id: 'image-1', image_alt: 'A landscape', duration_seconds: 0.8 }],
  ]);
});

test('flushes active image durations when hidden or on pagehide', () => {
  const images = ['image-2', 'image-3'].map(id => ({
    getAttribute(name) {
      return { 'data-now-image-id': id, 'data-now-image-alt': 'A city' }[name];
    },
  }));
  const { analyticsEvents, document, observers, fireWindowEvent, setTime } = initializeNow({ readyState: 'complete', images });

  setTime(1000);
  observers[0].trigger([{ target: images[0], isIntersecting: true }]);
  setTime(1700);
  document.visibilityState = 'hidden';
  fireWindowEvent('visibilitychange');

  document.visibilityState = 'visible';
  setTime(2000);
  observers[0].trigger([{ target: images[1], isIntersecting: true }]);
  setTime(2800);
  fireWindowEvent('pagehide');

  const durationEvents = analyticsEvents.filter((event) => (
    event[0] === 'gtag' ? event[2] : event[1]
  ) === 'Now Image View Duration');
  assert.equal(durationEvents.length, 4);
  const durations = durationEvents.map(([provider, first, second, third]) => ({
    provider,
    properties: JSON.parse(JSON.stringify(provider === 'gtag' ? third : second)),
  }));
  assert.deepEqual(durations, [
    { provider: 'posthog', properties: { image_id: 'image-2', image_alt: 'A city', duration_seconds: 0.7 } },
    { provider: 'gtag', properties: { image_id: 'image-2', image_alt: 'A city', duration_seconds: 0.7 } },
    { provider: 'posthog', properties: { image_id: 'image-3', image_alt: 'A city', duration_seconds: 0.8 } },
    { provider: 'gtag', properties: { image_id: 'image-3', image_alt: 'A city', duration_seconds: 0.8 } },
  ]);
});

test('does not initialize analytics when IntersectionObserver is unavailable', () => {
  const { documentListeners, listeners, observers } = initializeNow({ intersectionObserver: false });

  assert.equal(observers.length, 0);
  assert.equal(documentListeners.has('DOMContentLoaded'), false);
  assert.equal(listeners.has('visibilitychange'), false);
  assert.equal(listeners.has('pagehide'), false);
});