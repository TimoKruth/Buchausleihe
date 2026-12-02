const assert = require('node:assert/strict');
const { createReadStream, createWriteStream } = require('node:fs');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { test } = require('node:test');
const pacote = require('pacote');

async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'buchausleihe-tar-consumer-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  return cwd;
}

test('Pacote can stream and extract a package archive', { timeout: 10000 }, async (t) => {
  const cwd = await fixture(t);
  const packageDir = join(cwd, 'package');
  await mkdir(packageDir);
  await writeFile(join(packageDir, 'package.json'), '{"name":"fixture","version":"1.0.0"}');
  await writeFile(join(packageDir, '.gitignore'), 'ignored.txt\n');

  const requireFromPacote = createRequire(require.resolve('pacote/package.json'));
  const tar = requireFromPacote('tar');
  const archive = join(cwd, 'package.tgz');
  await pipeline(tar.c({ cwd, gzip: true }, ['package']), createWriteStream(archive));
  const destination = join(cwd, 'extracted');
  await pacote.extract(`file:${archive}`, destination, { cache: join(cwd, 'cache') });

  assert.equal(JSON.parse(await readFile(join(destination, 'package.json'), 'utf8')).name, 'fixture');
  assert.equal(await readFile(join(destination, '.npmignore'), 'utf8'), 'ignored.txt\n');
});

test('the node-gyp tar dependency extracts selected headers from a file and a stream', { timeout: 10000 }, async (t) => {
  const cwd = await fixture(t);
  const include = join(cwd, 'node', 'include');
  await mkdir(include, { recursive: true });
  await writeFile(join(include, 'node.h'), 'fixture header\n');
  await writeFile(join(include, 'README.txt'), 'ignored\n');

  const requireFromNodeGyp = createRequire(require.resolve('node-gyp/package.json'));
  const tar = requireFromNodeGyp('tar');
  const archive = join(cwd, 'headers.tgz');
  await tar.c({ cwd, file: archive, gzip: true }, ['node']);
  const options = { strip: 1, filter: (path) => path.endsWith('.h') };
  const fileDestination = join(cwd, 'file');
  const streamDestination = join(cwd, 'stream');
  await mkdir(fileDestination);
  await mkdir(streamDestination);
  await tar.extract({ ...options, cwd: fileDestination, file: archive });
  await pipeline(createReadStream(archive), tar.extract({ ...options, cwd: streamDestination }));

  for (const destination of [fileDestination, streamDestination]) {
    assert.equal(await readFile(join(destination, 'include', 'node.h'), 'utf8'), 'fixture header\n');
    await assert.rejects(readFile(join(destination, 'include', 'README.txt')), { code: 'ENOENT' });
  }
});
