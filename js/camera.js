const cameraErrors = {
  NotAllowedError: '摄像头未获授权。可在浏览器的网站设置中允许访问，或直接点下方手势。',
  NotFoundError: '没有找到摄像头，直接点下方手势也能玩。',
  NotReadableError: '摄像头可能正在被占用。关闭其他相机应用后再试，或直接点下方手势。',
  OverconstrainedError: '这个镜头暂时无法使用，请重新开启摄像头。',
  SecurityError: '请用浏览器打开 HTTPS 链接，或直接点下方手势。'
};

// Each permission request owns a session. Cancelling or leaving the page
// invalidates even an outstanding request, including late permission grants.
export class Camera {
  constructor(video, { onState, onSample, onError, albumOpen, paused }) {
    this.video = video;
    this.onState = onState;
    this.onSample = onSample;
    this.onError = onError;
    this.albumOpen = albumOpen;
    this.paused = paused;
    this.session = null;
  }

  get active() { return !!this.session; }

  async start() {
    if (this.active) return;
    if (!window.isSecureContext) {
      this.onError(cameraErrors.SecurityError);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onError('当前浏览器无法调用摄像头。请用系统浏览器打开，或直接点下方手势。');
      return;
    }
    const session = this.session = {
      controller: new AbortController(), devices: [], stream: null, ready: false,
      worker: null, engine: null, busy: false, videoTime: -1, lastTime: -Infinity
    };
    this.onState({ phase: 'opening' });
    if (await this.connect(session)) this.prepare(session);
  }

  async connect(session, deviceId) {
    try {
      const constraints = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'user' } };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { ...constraints, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
      });
      if (session !== this.session || document.hidden) {
        stream.getTracks().forEach(t => t.stop());
        if (session === this.session) this.stop();
        return false;
      }
      session.stream = stream;
      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings();
      session.deviceId = settings.deviceId || deviceId;
      session.mirror = settings.facingMode !== 'environment';
      this.video.classList.toggle('rear', !session.mirror);
      track.onended = () => {
        if (session === this.session && session.stream === stream) this.fail('摄像头已断开，可以重新开启。');
      };
      this.video.srcObject = stream;
      await this.video.play();
      if (session !== this.session) return false;
      session.playing = true;
      this.listDevices(session);
      return true;
    } catch (error) {
      if (session === this.session) this.fail(cameraErrors[error.name] || '暂时无法使用摄像头，请用系统浏览器打开，或点下方手势。');
      return false;
    }
  }

  async listDevices(session) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (this.session !== session) return;
      session.devices = devices.filter(d => d.kind === 'videoinput' && d.deviceId);
      if (session.ready && session.playing) this.showReady(session);
    } catch { /* Some browsers only expose the default camera. */ }
  }

  async switchLens() {
    const session = this.session;
    if (!session?.ready || !session.playing || session.devices.length < 2) return;
    this.onState({ phase: 'switching' });
    session.playing = false;
    session.stream.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
    const devices = session.devices;
    const current = devices.findIndex(d => d.deviceId === session.deviceId);
    const next = devices[(current + 1) % devices.length];
    if (await this.connect(session, next.deviceId)) this.showReady(session);
  }

  prepare(session) {
    this.onState({ phase: 'loading', percent: 0 });
    session.timeout = setTimeout(() => {
      if (this.session === session && !session.ready) this.fail('识别文件加载超时，请重试，或直接点下方手势。');
    }, 90000);

    // Prefer an isolated worker. Older WebKit versions may expose an
    // OffscreenCanvas but lack the WebGL context required by the worker.
    if (window.Worker && window.createImageBitmap && window.OffscreenCanvas) {
      try {
        const worker = session.worker = new Worker(new URL('./vision-worker.js', import.meta.url));
        worker.onmessage = ({ data }) => {
          if (this.session !== session || worker !== session.worker) return;
          if (data.type === 'progress') this.onState({ phase: 'loading', percent: data.percent });
          if (data.type === 'ready') this.beginFrames(session, data.features);
          if (data.type === 'sample') {
            session.busy = false;
            if (session.playing && !this.paused()) this.onSample(data.sample, data.time);
          }
          if (data.type === 'failed') {
            if (data.reason === 'download') this.fail('识别文件没能下载完成。请检查网络后重试，或直接点下方手势。');
            else this.useMainThread(session);
          }
        };
        worker.onerror = () => {
          if (this.session === session && worker === session.worker) this.useMainThread(session);
        };
        worker.postMessage({ type: 'load' });
        return;
      } catch { /* Continue with the same models on the main thread. */ }
    }
    this.useMainThread(session);
  }

  async useMainThread(session) {
    if (session !== this.session || session.fallback) return;
    session.fallback = true;
    session.worker?.terminate();
    session.worker = null;
    session.ready = session.busy = false;
    cancelAnimationFrame(session.animation);
    try {
      const { loadVision } = await import('./vision.js');
      if (session !== this.session) return;
      const engine = await loadVision(percent => {
        if (this.session === session) this.onState({ phase: 'loading', percent });
      }, session.controller.signal);
      if (session !== this.session) {
        engine.close();
        return;
      }
      session.engine = engine;
      this.beginFrames(session, engine.features);
    } catch {
      if (this.session === session) this.fail('当前浏览器未能载入动作识别。可以换用新版浏览器，或直接点下方手势。');
    }
  }

  showReady(session) {
    this.onState({ phase: 'live', features: session.features, canSwitch: session.devices.length > 1 });
  }

  beginFrames(session, features) {
    clearTimeout(session.timeout);
    session.ready = true;
    session.features = features;
    this.showReady(session);
    const tick = time => {
      if (this.session !== session || !session.ready) return;
      session.animation = requestAnimationFrame(tick);
      // One in-flight frame at most. Never enqueue camera frames behind a
      // slow inference, and never analyze identical decoded frames twice.
      if (!session.playing || session.busy || this.paused() || this.video.readyState < 2 ||
          this.video.currentTime === session.videoTime || time - session.lastTime < (session.worker ? 58 : 95)) return;
      session.videoTime = this.video.currentTime;
      session.lastTime = time;
      session.busy = true;
      this.sendFrame(session, time);
    };
    session.animation = requestAnimationFrame(tick);
  }

  async sendFrame(session, time) {
    const { worker, mirror } = session;
    const inAlbum = this.albumOpen();
    if (worker) {
      try {
        const frame = await createImageBitmap(this.video);
        if (session !== this.session || worker !== session.worker || !session.playing) {
          frame.close();
          session.busy = false;
          return;
        }
        worker.postMessage({ type: 'frame', frame, time, mirror, inAlbum }, [frame]);
      } catch {
        this.useMainThread(session);
      }
    } else {
      try {
        const sample = session.engine.analyze(this.video, time, mirror, inAlbum);
        this.onSample(sample, time);
      } catch {
        this.fail('识别已暂停，请重新开启摄像头，或直接点下方手势。');
      } finally {
        session.busy = false;
      }
    }
  }

  fail(message) {
    this.stop();
    this.onError(message);
  }

  stop() {
    const session = this.session;
    if (!session) return;
    this.session = null;
    clearTimeout(session.timeout);
    cancelAnimationFrame(session.animation);
    session.stream?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
    session.controller.abort();
    session.worker?.terminate();
    session.engine?.close();
    this.onState({ phase: 'off' });
  }
}
