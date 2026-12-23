import { FilesetResolver, HandLandmarker, FaceLandmarker } from '../assets/vision/vision_bundle.js';
import { readHand, readSmile } from './gestures.js';

const base = new URL('../assets/vision/', import.meta.url);

// Keep model downloads on the same origin as the page. Static hosts vary in
// whether they transparently decompress files ending in .gz.
async function download(url, signal, progress) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Model request failed: ' + response.status);
  const total = Number(response.headers.get('content-length'));
  const chunks = [];
  if (response.body?.getReader) {
    let size = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
      if (total) progress(Math.min(size / total, 1));
    }
  } else chunks.push(await response.arrayBuffer());
  const blob = new Blob(chunks);
  const header = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  progress(1);
  if (header[0] !== 31 || header[1] !== 139) return new Uint8Array(await blob.arrayBuffer());
  if (typeof DecompressionStream === 'function') {
    const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  await import('../assets/vision/pako_inflate.min.js');
  return self.pako.ungzip(new Uint8Array(await blob.arrayBuffer()));
}

export async function loadVision(report, signal) {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', base).href);
  const urls = [
    files.wasmBinaryPath + '.gz',
    new URL('hand_landmarker.task.gz', base),
    new URL('face_landmarker.task.gz', base)
  ];
  const fractions = [0, 0, 0];
  let percent = 0;
  const [wasm, handModel, faceModel] = await Promise.allSettled(urls.map((url, i) =>
    download(url, signal, fraction => {
      fractions[i] = fraction;
      const next = Math.floor(30 * (fractions[0] + fractions[1] + fractions[2]));
      if (next > percent) report(percent = next);
    })
  ));
  if (!wasm.value || (!handModel.value && !faceModel.value)) {
    throw new Error('download');
  }
  const wasmUrl = URL.createObjectURL(new Blob([wasm.value], { type: 'application/wasm' }));
  files.wasmBinaryPath = wasmUrl;

  // The WASM loader creates a shared factory. Initialize the two tasks in
  // sequence, allowing one feature to remain usable if the other fails.
  async function create(Task, model, options) {
    if (!model || signal?.aborted) return null;
    try {
      return await Task.createFromOptions(files, {
        baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
        runningMode: 'VIDEO',
        ...options
      });
    } catch {
      return null;
    }
  }
  let hands, face;
  try {
    hands = await create(HandLandmarker, handModel.value, {
      numHands: 1, minHandDetectionConfidence: .5, minTrackingConfidence: .5
    });
    report(95);
    face = await create(FaceLandmarker, faceModel.value, {
      numFaces: 1, outputFaceBlendshapes: true
    });
  } finally {
    URL.revokeObjectURL(wasmUrl);
  }
  if (!hands && !face) throw new Error('vision');

  let lastFace = -Infinity;
  let smile = null;
  return {
    features: { hands: !!hands, face: !!face },
    analyze(frame, time, mirror, inAlbum) {
      const aspect = (frame.videoWidth || frame.width) / (frame.videoHeight || frame.height);
      const hand = hands?.detectForVideo(frame, time).landmarks[0];
      // Facial expressions change more slowly. Skip them in the album.
      if (inAlbum) smile = null;
      else if (face && time - lastFace >= 100) {
        const result = face.detectForVideo(frame, time);
        smile = readSmile(result.faceBlendshapes[0]?.categories);
        lastFace = time;
      }
      return { hand: readHand(hand, aspect, mirror), smile };
    },
    close() {
      hands?.close();
      face?.close();
    }
  };
}
