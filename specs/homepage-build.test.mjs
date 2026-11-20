import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));

async function buildSite() {
  const directory = await fs.mkdtemp(path.join(projectRoot, '.homepage-build-test-'));
  await fs.cp(path.join(projectRoot, 'src'), path.join(directory, 'src'), {recursive: true});

  try {
    execFileSync(path.join(projectRoot, 'node_modules/.bin/eleventy'), [
      '--input=src',
      '--output=public',
      `--config=${path.join(projectRoot, 'eleventy.config.mjs')}`,
    ], {cwd: directory});
    return directory;
  } catch (error) {
    await fs.rm(directory, {recursive: true, force: true});
    throw error;
  }
}

async function buildProductionSite(directory) {
  await fs.rm(path.join(directory, 'public'), {recursive: true, force: true});
  await fs.rm(path.join(directory, 'dist'), {recursive: true, force: true});
  execFileSync(path.join(projectRoot, 'node_modules/.bin/eleventy'), [
    '--input=src',
    '--output=public',
    `--config=${path.join(projectRoot, 'eleventy.config.mjs')}`,
  ], {cwd: directory});
  execFileSync(path.join(projectRoot, 'node_modules/.bin/vite'), [
    'build',
    `--config=${path.join(projectRoot, 'vite.config.mjs')}`,
  ], {cwd: directory});
  await fs.cp(path.join(directory, 'public'), path.join(directory, 'dist'), {recursive: true});
}

test('homepage builds only once while blog archive pagination remains intact', async () => {
  const directory = await buildSite();
  try {
    const outputDirectory = path.join(directory, 'public');
    const homepage = await fs.readFile(path.join(outputDirectory, 'index.html'), 'utf8');

    assert.match(homepage, /The \(Real-ish\) Reason Spotify's Disco Logo Feels Wrong/);
    assert.equal((homepage.match(/<article class="blog-entry"/g) || []).length, 1);
    await assert.rejects(fs.access(path.join(outputDirectory, '.delete')));
    await fs.access(path.join(outputDirectory, 'blog/page-2/index.html'));
  } finally {
    await fs.rm(directory, {recursive: true, force: true});
  }
});

test('homepage still builds when the blog collection is empty', async () => {
  const directory = await fs.mkdtemp(path.join(projectRoot, '.homepage-build-test-'));
  try {
    const sourceDirectory = path.join(directory, 'src');
    await fs.cp(path.join(projectRoot, 'src'), sourceDirectory, {recursive: true});
    for (const file of await fs.readdir(path.join(sourceDirectory, 'blog'))) {
      if (file.endsWith('.md') && file !== 'index.md' && file !== 'rss.md') {
        await fs.rm(path.join(sourceDirectory, 'blog', file));
      }
    }

    execFileSync(path.join(projectRoot, 'node_modules/.bin/eleventy'), [
      '--input=src',
      '--output=public',
      `--config=${path.join(projectRoot, 'eleventy.config.mjs')}`,
    ], {cwd: directory});

    const homepage = await fs.readFile(path.join(directory, 'public/index.html'), 'utf8');
    assert.doesNotMatch(homepage, /<article class="blog-entry"/);
    await assert.rejects(fs.access(path.join(directory, 'public/.delete')));
  } finally {
    await fs.rm(directory, {recursive: true, force: true});
  }
});

test('production build preserves banners without .delete output on repeated builds', async () => {
  const directory = await fs.mkdtemp(path.join(projectRoot, '.homepage-build-test-'));
  try {
    await fs.cp(path.join(projectRoot, 'src'), path.join(directory, 'src'), {recursive: true});

    for (let build = 0; build < 2; build++) {
      await buildProductionSite(directory);

      for (const output of ['public', 'dist']) {
        const outputDirectory = path.join(directory, output);
        const homepage = await fs.readFile(path.join(outputDirectory, 'index.html'), 'utf8');
        assert.match(homepage, /^<!-- Generated on:/);
        assert.match(homepage, /The \(Real-ish\) Reason Spotify's Disco Logo Feels Wrong/);
        assert.equal((homepage.match(/<article class="blog-entry"/g) || []).length, 1);
        await fs.access(path.join(outputDirectory, 'blog/page-2/index.html'));
        assert.match(await fs.readFile(path.join(outputDirectory, 'scripts.js'), 'utf8'), /^\/\* Generated on:/);
        assert.match(await fs.readFile(path.join(outputDirectory, 'styles.min.css'), 'utf8'), /^\/\* Generated on:/);
        await assert.rejects(fs.access(path.join(outputDirectory, '.delete')));
      }
    }
  } finally {
    await fs.rm(directory, {recursive: true, force: true});
  }
});