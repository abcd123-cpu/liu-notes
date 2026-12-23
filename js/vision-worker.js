// MediaPipe 0.10 loads its WASM glue via importScripts in a classic worker.
// Only the gesture, fingertip position and smile score return to the page.
let engine;
self.onmessage = async ({ data }) => {
  const { frame, time, mirror, inAlbum } = data;
  try {
    if (data.type === 'load') {
      const { loadVision } = await import('./vision.js');
      engine = await loadVision(percent => self.postMessage({ type: 'progress', percent }));
      self.postMessage({ type: 'ready', features: engine.features });
    } else if (frame) {
      const sample = engine.analyze(frame, time, mirror, inAlbum);
      self.postMessage({ type: 'sample', sample, time });
    }
  } catch (error) {
    self.postMessage({ type: 'failed', reason: error.message });
  } finally {
    frame?.close();
  }
};
