const { PassThrough, Readable, Writable } = require('node:stream');
const tar = require('tar-v8');

// Pacote creates Node streams for archives without an output file.
function create(options, files) {
  const archive = tar.create(options, files);
  return options.file ? archive : Readable.fromWeb(archive);
}

// Pacote and node-gyp pipe Node streams into an extractor without an input file.
function extract(options) {
  if (options.file) return tar.extract(options);

  const input = new PassThrough();
  const extracted = tar.extract({ ...options, input });
  const stream = new Writable({
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback);
    },
    final(callback) {
      input.end();
      extracted.then(() => callback(), callback);
    },
    destroy(error, callback) {
      input.destroy();
      callback(error);
    },
  });

  // Pacote resolves extraction on the legacy end event.
  stream.on('finish', () => stream.emit('end'));
  extracted.catch((error) => stream.destroy(error));
  return stream;
}

module.exports = { c: create, x: extract, extract };
