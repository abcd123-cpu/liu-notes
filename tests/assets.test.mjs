import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const read = name => readFile(new URL('../assets/' + name, import.meta.url));

test('two deployable WASM variants and both MediaPipe task bundles decompress', async () => {
  for (const suffix of ['internal', 'nosimd_internal']) {
    const binary = gunzipSync(await read('vision/wasm/vision_wasm_' + suffix + '.wasm.gz'));
    assert.ok(WebAssembly.validate(binary));
  }
  for (const [task, expected] of [['hand', 7819105], ['face', 3758596]]) {
    const model = gunzipSync(await read('vision/' + task + '_landmarker.task.gz'));
    assert.equal(model.byteLength, expected);
    assert.ok(model.includes(Buffer.from('.tflite')));
  }
});

test('album contains seven numbered WebP illustrations without EXIF', async () => {
  const files = await readdir(new URL('../assets/photos/', import.meta.url));
  assert.deepEqual(files.sort(), Array.from({ length: 7 }, (_, i) => '0' + (i + 1) + '.webp'));
  for (const file of files) {
    const image = await read('photos/' + file);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.ok(!image.includes(Buffer.from('EXIF')));
  }
});
