import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import configure from '../eleventy.config.mjs';

test('script builds can run repeatedly and concurrently without modifying sources', async () => {
  const originalDir = process.cwd();
  const directory = await fs.mkdtemp(path.join(originalDir, '.scripts-build-test-'));
  try {
    process.chdir(directory);
    const scriptsDir = path.join(directory, 'src/_scripts');
    await fs.mkdir(scriptsDir, {recursive: true});
    await fs.writeFile(path.join(scriptsDir, 'example.mjs'), 'console.log("script build marker");');

    let beforeBuild;
    const config = new Proxy({}, {
      get: (_, property) => property === 'on'
        ? (event, callback) => { if (event === 'eleventy.before') beforeBuild = callback; }
        : () => {},
    });
    await configure(config);
    await Promise.all([beforeBuild(), beforeBuild()]);
    await beforeBuild();

    assert.deepEqual(await fs.readdir(scriptsDir), ['example.mjs']);
    for (const file of ['scripts.js', 'scripts.min.js']) {
      assert.match(await fs.readFile(path.join(directory, 'public', file), 'utf8'), /script build marker/);
      await fs.access(path.join(directory, 'public', `${file}.map`));
    }
  } finally {
    process.chdir(originalDir);
    await fs.rm(directory, {recursive: true, force: true});
  }
});