import { test } from 'node:test';
import assert from 'node:assert/strict';
import { squareCrop, outputSize, checkRawFile, RAW_MAX_BYTES } from '../assets/js/lib/image.js';

test('squareCrop centraliza o quadrado', () => {
  assert.deepEqual(squareCrop(1000, 500), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(squareCrop(300, 800), { sx: 0, sy: 250, size: 300 });
  assert.deepEqual(squareCrop(1001, 500), { sx: 250, sy: 0, size: 500 });
  assert.deepEqual(squareCrop(400, 400), { sx: 0, sy: 0, size: 400 });
});

test('outputSize limita em 512 sem ampliar', () => {
  assert.equal(outputSize(2000), 512);
  assert.equal(outputSize(300), 300);
});

test('checkRawFile', () => {
  assert.equal(checkRawFile({ type: 'image/png', size: 1000 }), null);
  assert.match(checkRawFile({ type: 'application/pdf', size: 1000 }), /imagem/);
  assert.match(checkRawFile({ type: 'image/jpeg', size: RAW_MAX_BYTES + 1 }), /15 MB/);
});
