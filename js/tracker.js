// Camera access and foot detection (MediaPipe Pose Landmarker, runs on the device).

const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const ANKLE = 27; // left; right = +1
const HEEL = 29;
const TOE = 31;
const MIN_VISIBILITY = 0.5;

export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
  }

  get active() {
    return !!this.stream;
  }

  get aspect() {
    return this.video.videoWidth && this.video.videoHeight ? this.video.videoWidth / this.video.videoHeight : 4 / 3;
  }

  async start(facing) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('A kamera csak biztonságos (https://) oldalon érhető el.');
    }
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    if (!this.video.videoWidth) {
      await new Promise((resolve) => this.video.addEventListener('loadedmetadata', resolve, { once: true }));
    }
  }

  stop() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

/** Where a foot touches the floor, in normalised image coordinates. */
function footPoint(landmarks, side) {
  const heel = landmarks[HEEL + side];
  const toe = landmarks[TOE + side];
  const ankle = landmarks[ANKLE + side];
  const seen = (p) => p && (p.visibility ?? 1) >= MIN_VISIBILITY;
  if (seen(heel) && seen(toe)) return { x: (heel.x + toe.x) / 2, y: (heel.y + toe.y) / 2 };
  if (seen(ankle)) return { x: ankle.x, y: ankle.y };
  return null;
}

export class PoseTracker {
  constructor() {
    this.landmarker = null;
    this.loading = null;
    this.running = false;
    this.lastVideoTime = -1;
  }

  get ready() {
    return !!this.landmarker;
  }

  load() {
    this.loading ??= this.#create().catch((err) => {
      this.loading = null;
      throw err;
    });
    return this.loading;
  }

  async #create() {
    const { FilesetResolver, PoseLandmarker } = await import(`${MEDIAPIPE}/vision_bundle.mjs`);
    const fileset = await FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    try {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      this.landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
    }
  }

  /**
   * Start detecting on every new camera frame.
   * @param {(result: {t: number, feet: ({x: number, y: number} | null)[]}) => void} onFeet
   *        feet = [left, right]; t = performance.now() of the detection
   */
  run(video, onFeet) {
    this.onFeet = onFeet;
    if (this.running) return;
    this.running = true;
    const step = () => {
      if (!this.running) return;
      requestAnimationFrame(step);
      if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = video.currentTime;
      const t = performance.now();
      let result;
      try {
        result = this.landmarker.detectForVideo(video, t);
      } catch (err) {
        console.warn('pose detection failed', err);
        return;
      }
      const landmarks = result.landmarks?.[0];
      this.onFeet({ t, feet: landmarks ? [footPoint(landmarks, 0), footPoint(landmarks, 1)] : [null, null] });
    };
    requestAnimationFrame(step);
  }

  stop() {
    this.running = false;
  }
}
