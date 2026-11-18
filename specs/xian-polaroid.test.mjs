import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { Liquid } from 'liquidjs';

const nowTemplate = readFileSync(new URL('../src/_includes/layouts/now/now.liquid', import.meta.url), 'utf8');
const homepageTemplate = readFileSync(new URL('../src/_includes/layouts/homepage/homepage.liquid', import.meta.url), 'utf8');
const polaroidScript = readFileSync(new URL('../src/_scripts/xian-polaroid.mjs', import.meta.url), 'utf8');
const homepageHeroTemplate = homepageTemplate.match(
  /{% assign latestNowImage = now\.data \| first %}[\s\S]*?{% endif %}/
)?.[0];

async function renderHomepageHero(now) {
  const liquid = new Liquid();
  return liquid.parseAndRender(homepageHeroTemplate, { now });
}

function initializePolaroid() {
  const customElements = new Map();
  const observers = [];

  class FakeElement {
    constructor(tagName = '') {
      this.tagName = tagName.toLowerCase();
      this.children = [];
      this.parentElement = null;
      this.attributes = new Map();
      this.style = { setProperty() {} };
      this.textContent = '';
    }

    setAttribute(name, value) {
      const oldValue = this.getAttribute(name);
      this.attributes.set(name, String(value));
      if (oldValue !== String(value)) {
        this.attributeChangedCallback?.(name, oldValue, String(value));
      }
    }

    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    }

    removeAttribute(name) {
      const oldValue = this.getAttribute(name);
      this.attributes.delete(name);
      if (oldValue !== null) {
        this.attributeChangedCallback?.(name, oldValue, null);
      }
    }

    appendChild(child) {
      child.parentElement?.removeChild(child);
      child.parentElement = this;
      this.children.push(child);
      return child;
    }

    removeChild(child) {
      this.children = this.children.filter((candidate) => candidate !== child);
      child.parentElement = null;
      return child;
    }

    querySelector(selector) {
      return selector === 'figure' ? this.children.find((child) => child.tagName === 'figure') ?? null : null;
    }
  }

  class FakeHTMLElement extends FakeElement {}

  class FakeIntersectionObserver {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }

    observe() {}
    unobserve() {}
  }

  const document = {
    createElement: (tagName) => new FakeElement(tagName),
    getElementById: () => null,
    head: new FakeElement('head'),
  };
  const window = { customElements: { define: (name, component) => customElements.set(name, component) } };

  runInNewContext(polaroidScript, {
    HTMLElement: FakeHTMLElement,
    IntersectionObserver: FakeIntersectionObserver,
    customElements: window.customElements,
    document,
    requestAnimationFrame: (callback) => callback(),
    window,
  });

  const Polaroid = customElements.get('xian-polaroid');
  const polaroid = new Polaroid();
  polaroid.appendChild(new FakeElement('figure'));

  return { polaroid, observers };
}

function getTimestamp(polaroid) {
  return polaroid.children.find((child) => child.getAttribute('slot') === 'timestamp') ?? null;
}

test('formats timestamp attributes as timezone-stable abbreviated dates', () => {
  const dates = [
    ['2026-01-02T03-04-05Z', '2026-01-02', "JAN 02 '26"],
    ['2026-02-18T03-04-05Z', '2026-02-18', "FEB 18 '26"],
    ['2026-03-18T03-04-05Z', '2026-03-18', "MAR 18 '26"],
    ['2026-04-18T03-04-05Z', '2026-04-18', "APR 18 '26"],
    ['2026-05-18T03-04-05Z', '2026-05-18', "MAY 18 '26"],
    ['2026-06-18T03-04-05Z', '2026-06-18', "JUN 18 '26"],
    ['2026-07-18T03-04-05Z', '2026-07-18', "JUL 18 '26"],
    ['2026-08-18T03-04-05Z', '2026-08-18', "AUG 18 '26"],
    ['2026-09-18T03-04-05Z', '2026-09-18', "SEP 18 '26"],
    ['2026-10-18T03-04-05Z', '2026-10-18', "OCT 18 '26"],
    ['2026-11-18T10-02-53Z', '2026-11-18', "NOV 18 '26"],
    ['2026-12-31T23-59-59Z', '2026-12-31', "DEC 31 '26"],
    ['2026-11-18', '2026-11-18', "NOV 18 '26"],
    ['2000-02-29T00-00-00Z', '2000-02-29', "FEB 29 '00"],
    ['2006-01-02T00-00-00Z', '2006-01-02', "JAN 02 '06"],
  ];

  for (const [timestamp, dateTime, displayDate] of dates) {
    const { polaroid } = initializePolaroid();
    polaroid.setAttribute('timestamp', timestamp);
    polaroid.connectedCallback();

    const time = getTimestamp(polaroid);
    assert.ok(time, `Expected ${timestamp} to produce a timestamp`);
    assert.equal(time.tagName, 'time');
    assert.equal(time.getAttribute('datetime'), dateTime);
    assert.equal(time.textContent, displayDate);
  }
});

test('sets a timezone-stable full-date title on the timestamp', () => {
  const dates = [
    ['2026-11-18T10-02-53Z', 'Wednesday, November 18, 2026'],
    ['2026-01-02T03-04-05Z', 'Friday, January 2, 2026'],
    ['2024-02-29T10-02-53Z', 'Thursday, February 29, 2024'],
    ['2026-12-31T23-59-59Z', 'Thursday, December 31, 2026'],
    ['0006-01-02T00-00-00Z', 'Monday, January 2, 0006'],
  ];

  for (const [timestamp, title] of dates) {
    const { polaroid } = initializePolaroid();
    polaroid.setAttribute('timestamp', timestamp);
    polaroid.connectedCallback();

    assert.equal(getTimestamp(polaroid).getAttribute('title'), title);
  }
});

test('omits missing or invalid timestamps', () => {
  const invalidTimestamps = [
    'not-a-date',
    '2026-13-01T00-00-00Z',
    '2026-02-29T00-00-00Z',
    '2026-04-31T00-00-00Z',
  ];

  for (const timestamp of [null, ...invalidTimestamps]) {
    const { polaroid } = initializePolaroid();
    if (timestamp !== null) {
      polaroid.setAttribute('timestamp', timestamp);
    }
    polaroid.connectedCallback();

    assert.equal(getTimestamp(polaroid), null, `Expected ${timestamp} not to produce a timestamp`);
  }
});

test('updates and removes the generated timestamp when its attribute changes', () => {
  const { polaroid } = initializePolaroid();
  polaroid.setAttribute('timestamp', '2026-11-18T10-02-53Z');
  polaroid.connectedCallback();

  const time = getTimestamp(polaroid);
  assert.ok(time);
  assert.equal(time.textContent, "NOV 18 '26");

  polaroid.setAttribute('timestamp', '2024-02-29T10-02-53Z');
  assert.equal(getTimestamp(polaroid), time);
  assert.equal(time.getAttribute('datetime'), '2024-02-29');
  assert.equal(time.textContent, "FEB 29 '24");
  assert.equal(time.getAttribute('title'), 'Thursday, February 29, 2024');

  polaroid.setAttribute('timestamp', 'invalid');
  assert.equal(getTimestamp(polaroid), null);

  polaroid.setAttribute('timestamp', '2026-12-31T23-59-59Z');
  assert.equal(getTimestamp(polaroid).textContent, "DEC 31 '26");

  polaroid.removeAttribute('timestamp');
  assert.equal(getTimestamp(polaroid), null);
});

test('does not duplicate the timestamp when the element reconnects', () => {
  const { polaroid } = initializePolaroid();
  polaroid.setAttribute('timestamp', '2026-11-18T10-02-53Z');
  polaroid.connectedCallback();
  const time = getTimestamp(polaroid);

  polaroid.connectedCallback();

  assert.equal(polaroid.children.filter((child) => child.getAttribute('slot') === 'timestamp').length, 1);
  assert.equal(getTimestamp(polaroid), time);
});

test('passes each /now image ID to the component timestamp attribute', () => {
  assert.match(nowTemplate, /<xian-polaroid[^>]*timestamp="\{\{ item\.id \| escape \}\}"/);
  assert.doesNotMatch(nowTemplate, /{% assign imageDate = item\.id/);
  assert.doesNotMatch(nowTemplate, /<time slot="timestamp"/);
});

test('passes the latest homepage image ID to the component timestamp attribute', async () => {
  assert.ok(homepageHeroTemplate, 'Expected to find the homepage hero Liquid template');
  const output = await renderHomepageHero({
    data: [
      {
        id: '2026-11-18T10-02-53Z&"timestamp',
        attributes: { avif: '/latest.avif', jpg: '/latest.jpg', alt: 'Latest photo' },
      },
      {
        id: '2026-11-17T21-36-48Z',
        attributes: { avif: '/older.avif', jpg: '/older.jpg', alt: 'Older photo' },
      },
    ],
  });

  assert.match(output, /<xian-polaroid timestamp="2026-11-18T10-02-53Z&amp;&#34;timestamp">/);
  assert.doesNotMatch(output, /timestamp="2026-11-17T21-36-48Z"/);
});

test('omits the homepage timestamp when there is no latest image', async () => {
  const output = await renderHomepageHero({ data: [] });

  assert.doesNotMatch(output, /<xian-polaroid/);
  assert.doesNotMatch(output, /slot="timestamp"/);
});

test('styles an optional timestamp slot as vertical glowing MonoLisa text', () => {
  const timestampStyle = polaroidScript.match(
    /xian-polaroid > \[slot="timestamp"\] \{([\s\S]*?)\n        \}/
  )?.[1];

  assert.ok(timestampStyle, 'Expected the polaroid component to style its timestamp slot');
  assert.match(polaroidScript, /xian-polaroid \{[\s\S]*?position: relative;/);
  assert.match(timestampStyle, /color: hsl\(32, 100%, 56%\);/);
  assert.match(timestampStyle, /font-family: var\(--monolisa\), monospace;/);
  assert.match(timestampStyle, /position: absolute;/);
  assert.match(timestampStyle, /text-shadow: 0 0 \.35em hsla\(32, 100%, 56%, \.8\);/);
  assert.match(timestampStyle, /writing-mode: vertical-rl;/);
});