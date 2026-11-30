// Record a sequence of SVG frames (one per year) as a video, using only browser APIs:
// each frame is drawn on a canvas whose stream feeds a MediaRecorder in real time.
// MP4 is preferred where the browser can encode it (it plays in presentation software);
// WebM is the fallback. The pure helpers are unit-tested in tests/recorder.test.ts.

/** Container and codec preferences, most widely playable first. */
export const videoTypes = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];
/** How long each year stays on screen, and the last year, in milliseconds. */
export const frameHold = 1500;
export const lastFrameHold = 2500;
/** Width of the video in pixels: twice the 900-unit map viewBox, so labels stay sharp. */
export const videoWidth = 1800;

export function pickVideoType(isSupported: (type: string) => boolean) {
  return videoTypes.find(type => isSupported(type)) ?? null;
}

export const videoExtension = (type: string) => (type.startsWith('video/mp4') ? 'mp4' : 'webm');

/** H.264 and most encoders need even frame dimensions. */
export const evenSize = (width: number, height: number): [number, number] => [2 * Math.ceil(width / 2), 2 * Math.ceil(height / 2)];

/** The best supported video type, or null where the browser cannot record a canvas. */
export function recordingType() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return pickVideoType(type => MediaRecorder.isTypeSupported(type));
}

/** Decode an SVG document as an image; a data: URL is allowed by the page's Content-Security-Policy. */
export async function svgToImage(svg: string) {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  const image = new Image();
  image.src = `data:image/svg+xml;base64,${btoa(binary)}`;
  await image.decode();
  return image;
}

function wait(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = window.setTimeout(resolve, milliseconds);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(signal.reason);
      },
      {once: true},
    );
  });
}

type RecordOptions = {type: string; signal: AbortSignal; onFrame?: (index: number) => void};

/**
 * Record the frames in order, holding each for `frameHold` (the last for `lastFrameHold`).
 * Frames of different heights are top-aligned on a white canvas sized for the tallest.
 * Rejects with the signal's reason if aborted; nothing is kept from a cancelled recording.
 */
export async function recordSvgFrames(frames: string[], {type, signal, onFrame}: RecordOptions) {
  if (!frames.length) throw new Error('No frames to record');
  const images = await Promise.all(frames.map(svgToImage));
  const scale = videoWidth / images[0].naturalWidth;
  const [width, height] = evenSize(videoWidth, Math.max(...images.map(image => image.naturalHeight)) * scale);
  const canvas = Object.assign(document.createElement('canvas'), {width, height});
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  let current = images[0];
  const draw = () => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(current, 0, 0, current.naturalWidth * scale, current.naturalHeight * scale);
  };
  draw();
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: 8_000_000});
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', event => {
    if (event.data.size) chunks.push(event.data);
  });
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.addEventListener('stop', () => resolve());
    recorder.addEventListener('error', () => reject(new Error('Video encoding failed')));
  });
  // Redraw continuously so that every held frame produces video frames, whatever the encoder.
  const timer = window.setInterval(draw, 1000 / 30);
  try {
    recorder.start(500);
    for (const [index, image] of images.entries()) {
      current = image;
      draw();
      onFrame?.(index);
      await wait(index === images.length - 1 ? lastFrameHold : frameHold, signal);
    }
  } finally {
    window.clearInterval(timer);
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach(track => track.stop());
  }
  await stopped;
  const blob = new Blob(chunks, {type: type.split(';')[0]});
  if (!blob.size) throw new Error('The browser produced an empty video');
  return blob;
}
