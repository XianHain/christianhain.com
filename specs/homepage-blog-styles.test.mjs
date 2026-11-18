import assert from 'node:assert/strict';
import path from 'node:path';
import * as sass from 'sass';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const stylesheet = sass.compile(path.join(projectRoot, 'src/_scss/styles.scss')).css;

test('homepage blog decoration is scoped to the homepage', () => {
  assert.match(stylesheet, /\[data-pagename=homepage\]\s+\.blog\s*\{[^}]*padding:\s*4rem 1rem 0/);
  assert.match(stylesheet, /\[data-pagename=homepage\]\s+\.blog::before\s*\{/);
  assert.doesNotMatch(stylesheet, /(?:^|})\s*\.blog\s*\{[^}]*padding:\s*4rem 1rem 0/);
  assert.doesNotMatch(stylesheet, /(?:^|})\s*\.blog::before\s*\{/);
});