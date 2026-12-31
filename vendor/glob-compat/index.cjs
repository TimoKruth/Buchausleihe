const { lstatSync, statSync } = require('node:fs');
const { resolve } = require('node:path');
const { Readable } = require('node:stream');
const { callbackify } = require('node:util');
const patchedGlob = require('glob-v15');
const { glob, globSync, hasMagic } = patchedGlob;

const legacyDefaults = {
  magicalBraces: true,
  windowsPathsNoEscape: process.platform === 'win32',
};

function sortMatches(matches, { nosort } = {}) {
  return nosort ? matches : matches.sort((left, right) => left.localeCompare(right, 'en'));
}

// Rimraf and Karma's shell completion call glob with a Node callback.
const find = callbackify(async (pattern, options) => {
  const matches = await glob(pattern, { ...legacyDefaults, ...options });
  return sortMatches(matches, options);
});

// Karma's file list reads synchronous results and their timestamps from Glob.
class Glob extends patchedGlob.Glob {
  constructor(pattern, options) {
    super(pattern, options?.sync ? { ...legacyDefaults, ...options } : options);
    if (!options.sync) return;

    this.found = [];
    this.statCache = Object.create(null);
    for (const match of sortMatches(this.walkSync(), options)) {
      const filename = resolve(this.cwd, match);
      const stat = statSync(filename, { throwIfNoEntry: false })
        ?? lstatSync(filename, { throwIfNoEntry: false });
      if (stat) {
        this.found.push(match);
        this.statCache[match] = stat;
      }
    }
  }
}

module.exports = Object.assign(find, patchedGlob, {
  Glob,
  // Glob 15 exposes an async iterator in place of its stream API.
  globStream: (pattern, options) => Readable.from(patchedGlob.globIterate(pattern, options)),
  sync: (pattern, options) => sortMatches(globSync(pattern, { ...legacyDefaults, ...options }), options),
  hasMagic: (pattern, options) => hasMagic(pattern, { ...legacyDefaults, ...options }),
});
