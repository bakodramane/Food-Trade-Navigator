import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evenSize, pickVideoType, videoExtension, videoTypes} from '../src/recorder.ts';

test('MP4 is preferred where the browser can encode it, WebM otherwise', () => {
  assert.equal(
    pickVideoType(() => true),
    videoTypes[0],
  );
  assert.equal(
    pickVideoType(type => type.startsWith('video/webm')),
    'video/webm;codecs=vp9',
  );
  assert.equal(
    pickVideoType(type => type === 'video/webm'),
    'video/webm',
  );
  assert.equal(
    pickVideoType(() => false),
    null,
  );
});

test('the file extension follows the container', () => {
  assert.equal(videoExtension('video/mp4;codecs=avc1.42E01E'), 'mp4');
  assert.equal(videoExtension('video/webm;codecs=vp9'), 'webm');
});

test('frame dimensions are rounded up to even numbers', () => {
  assert.deepEqual(evenSize(1800, 1051.3), [1800, 1052]);
  assert.deepEqual(evenSize(1799, 1000), [1800, 1000]);
});
