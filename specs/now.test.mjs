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
  gallery = null,
  controls = null,
  intersectionObserver = true,
  prefersReducedMotion = false,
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
    innerHeight: 800,
    addEventListener(eventName, listener) {
      const eventListeners = listeners.get(eventName) || [];
      eventListeners.push(listener);
      listeners.set(eventName, eventListeners);
    },
    matchMedia(query) {
      return { matches: query.includes('prefers-reduced-motion') ? prefersReducedMotion : viewportWidth >= 769 };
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
      if (selector === '.now-gallery__item') {
        return firstItem;
      }
      if (selector === '.now-gallery') {
        return gallery;
      }
      if (selector === '.now-gallery__controls') {
        return controls;
      }
      assert.fail(`Unexpected selector: ${selector}`);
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
    gallery,
    controls,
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

function createCarousel(itemCount = 3, orientation = 'horizontal') {
  const galleryListeners = new Map();
  const imageLoadStatesAtScroll = [];
  const gallery = {
    clientWidth: 1000,
    scrollLeft: 0,
    scrollTop: 0,
    addEventListener(eventName, listener) {
      const eventListeners = galleryListeners.get(eventName) || [];
      eventListeners.push(listener);
      galleryListeners.set(eventName, eventListeners);
    },
    getBoundingClientRect() {
      return { left: 0, width: this.clientWidth };
    },
  };
  const items = Array.from({ length: itemCount }, (_, index) => ({
    offsetLeft: index * gallery.clientWidth,
    offsetTop: index * 800,
    image: { loading: 'lazy' },
    scrollCalls: [],
    querySelector(selector) {
      assert.equal(selector, '.now-gallery__polaroid img');
      return this.image;
    },
    getBoundingClientRect() {
      return {
        left: orientation === 'horizontal' ? this.offsetLeft - gallery.scrollLeft : 0,
        top: orientation === 'vertical' ? this.offsetTop - gallery.scrollTop : 0,
        width: gallery.clientWidth,
        height: 800,
      };
    },
    scrollIntoView(options) {
      this.scrollCalls.push(options);
      imageLoadStatesAtScroll.push(items.map(item => item.image.loading));
      if (orientation === 'horizontal') {
        gallery.scrollLeft = this.offsetLeft;
      } else {
        gallery.scrollTop = this.offsetTop;
      }
      for (const listener of galleryListeners.get('scroll') || []) {
        listener();
      }
    },
  }));
  const buttons = new Map();
  const controls = {
    hidden: true,
    querySelector(selector) {
      return buttons.get(selector);
    },
  };
  ['[data-now-previous]', '[data-now-next]'].forEach((selector) => {
    const listeners = [];
    buttons.set(selector, {
      addEventListener(eventName, listener) {
        assert.equal(eventName, 'click');
        listeners.push(listener);
      },
      hidden: false,
      click() {
        listeners.forEach(listener => listener());
      },
      listeners,
    });
  });
  gallery.querySelectorAll = (selector) => {
    assert.equal(selector, '.now-gallery__item');
    return items;
  };

  return {
    buttons,
    controls,
    gallery,
    imageLoadStatesAtScroll,
    items,
    fireScroll() {
      for (const listener of galleryListeners.get('scroll') || []) {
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

test('desktop controls navigate centered items and hide controls at the endpoints', () => {
  const carousel = createCarousel();
  const { controls } = initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });
  const previous = carousel.buttons.get('[data-now-previous]');
  const next = carousel.buttons.get('[data-now-next]');

  assert.equal(controls.hidden, false);
  assert.equal(previous.hidden, true);
  assert.equal(next.hidden, false);
  next.click();
  assert.equal(carousel.items[1].scrollCalls.length, 1);
  assert.equal(previous.hidden, false);
  assert.equal(next.hidden, false);
  assert.deepEqual(JSON.parse(JSON.stringify(carousel.items[1].scrollCalls[0])), {
    block: 'nearest',
    inline: 'center',
    behavior: 'smooth',
  });
  next.click();
  assert.equal(carousel.items[2].scrollCalls.length, 1);
  assert.equal(previous.hidden, false);
  assert.equal(next.hidden, true);
  previous.click();
  assert.equal(carousel.items[1].scrollCalls.length, 2);
  assert.equal(next.hidden, false);
});

test('preloads the current and adjacent desktop slides, including after navigation', () => {
  const carousel = createCarousel(6);
  initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });

  assert.deepEqual(carousel.items.map(item => item.image.loading), [
    'eager', 'eager', 'lazy', 'lazy', 'lazy', 'lazy',
  ]);

  carousel.gallery.scrollLeft = 2000;
  carousel.fireScroll();
  assert.deepEqual(carousel.items.map(item => item.image.loading), [
    'eager', 'eager', 'eager', 'eager', 'lazy', 'lazy',
  ]);

  carousel.buttons.get('[data-now-next]').click();
  assert.deepEqual(carousel.imageLoadStatesAtScroll.at(-1), [
    'eager', 'eager', 'eager', 'eager', 'eager', 'lazy',
  ]);
  assert.deepEqual(carousel.items.map(item => item.image.loading), [
    'eager', 'eager', 'eager', 'eager', 'eager', 'lazy',
  ]);
});

test('preloads around the nearest slide while the mobile page scrolls vertically', () => {
  const carousel = createCarousel(5, 'vertical');
  const { fireWindowEvent } = initializeNow({
    firstItem: carousel.items[0],
    viewportWidth: 390,
    gallery: carousel.gallery,
    controls: carousel.controls,
  });

  carousel.gallery.scrollTop = 1600;
  fireWindowEvent('scroll');
  assert.deepEqual(carousel.items.map(item => item.image.loading), [
    'eager', 'eager', 'eager', 'eager', 'lazy',
  ]);

  carousel.gallery.scrollTop = 2400;
  fireWindowEvent('scroll');
  assert.deepEqual(carousel.items.map(item => item.image.loading), [
    'eager', 'eager', 'eager', 'eager', 'eager',
  ]);
});

test('desktop controls follow the nearest item after manual scrolling and stop at bounds', () => {
  const carousel = createCarousel();
  const { controls } = initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });
  const previous = carousel.buttons.get('[data-now-previous]');
  const next = carousel.buttons.get('[data-now-next]');

  assert.equal(previous.hidden, true);
  assert.equal(next.hidden, false);
  previous.click();
  assert.equal(carousel.items[0].scrollCalls.length, 0);
  carousel.gallery.scrollLeft = 2000;
  carousel.fireScroll();
  assert.equal(previous.hidden, false);
  assert.equal(next.hidden, true);
  previous.click();
  assert.equal(carousel.items[1].scrollCalls.length, 1);
  assert.equal(next.hidden, false);
  next.click();
  assert.equal(carousel.items[2].scrollCalls.length, 1);
  assert.equal(next.hidden, true);
  next.click();
  assert.equal(carousel.items[2].scrollCalls.length, 1);
  assert.equal(controls.hidden, false);
});

test('updates endpoint button visibility after a viewport resize', () => {
  const carousel = createCarousel();
  const { fireWindowEvent } = initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });
  const previous = carousel.buttons.get('[data-now-previous]');
  const next = carousel.buttons.get('[data-now-next]');

  carousel.gallery.scrollLeft = 2000;
  fireWindowEvent('resize');

  assert.equal(previous.hidden, false);
  assert.equal(next.hidden, true);
});

test('hides desktop controls when there are fewer than two items', () => {
  const carousel = createCarousel(1);
  const { controls } = initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });

  assert.equal(controls.hidden, true);
  assert.equal(carousel.buttons.get('[data-now-next]').listeners.length, 0);
  assert.equal(carousel.items[0].image.loading, 'eager');
});

test('hides desktop controls and preloads safely for an empty gallery', () => {
  const carousel = createCarousel(0);

  assert.doesNotThrow(() => initializeNow({
    firstItem: null,
    gallery: carousel.gallery,
    controls: carousel.controls,
  }));
  assert.equal(carousel.controls.hidden, true);
  assert.equal(carousel.buttons.get('[data-now-previous]').listeners.length, 0);
  assert.equal(carousel.buttons.get('[data-now-next]').listeners.length, 0);
});

test('preloads around the current slide when desktop controls are missing', () => {
  const carousel = createCarousel(3);

  assert.doesNotThrow(() => initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
  }));
  assert.deepEqual(carousel.items.map(item => item.image.loading), ['eager', 'eager', 'lazy']);
});

test('hides desktop controls when one navigation button is missing', () => {
  const carousel = createCarousel(3);
  carousel.buttons.delete('[data-now-next]');
  initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });

  assert.equal(carousel.controls.hidden, true);
  assert.equal(carousel.buttons.get('[data-now-previous]').listeners.length, 0);
  assert.deepEqual(carousel.items.map(item => item.image.loading), ['eager', 'eager', 'lazy']);
});

test('handles a missing gallery and uses instant navigation for reduced motion', () => {
  const controls = { hidden: false };
  assert.doesNotThrow(() => initializeNow({ controls }));
  assert.equal(controls.hidden, false);

  const carousel = createCarousel();
  initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
    prefersReducedMotion: true,
  });
  carousel.buttons.get('[data-now-next]').click();
  assert.equal(carousel.items[1].scrollCalls[0].behavior, 'instant');
});

test('does not alter scroll restoration or add listeners on other pages', () => {
  const { listeners, window } = initializeNow({ pageName: 'homepage', readyState: 'complete' });

  assert.equal(window.history.scrollRestoration, 'auto');
  assert.equal(listeners.size, 0);
});

test('repeated init does not add duplicate pageshow listeners', () => {
  const carousel = createCarousel();
  const {
    documentListeners,
    itemScrollCalls,
    listeners,
    observers,
    scrollCalls,
    window,
    showPage,
  } = initializeNow({
    firstItem: carousel.items[0],
    gallery: carousel.gallery,
    controls: carousel.controls,
  });

  window.xian.now.init();
  assert.equal(listeners.get('pageshow').length, 1);
  assert.equal(carousel.buttons.get('[data-now-previous]').listeners.length, 1);
  assert.equal(carousel.buttons.get('[data-now-next]').listeners.length, 1);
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