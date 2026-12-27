import { LANDMARKS, MEDIAPIPE_URLS } from "./config.js";

function distance(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function calculateEAR(landmarks, eyeIndices) {
  const v1 = distance(landmarks[eyeIndices[1]], landmarks[eyeIndices[5]]);
  const v2 = distance(landmarks[eyeIndices[2]], landmarks[eyeIndices[4]]);
  const h = distance(landmarks[eyeIndices[0]], landmarks[eyeIndices[3]]);
  return (v1 + v2) / (2.0 * h);
}

function calculateMAR(landmarks) {
  const m = LANDMARKS.MOUTH;
  const v = distance(landmarks[m[2]], landmarks[m[3]]);
  const h = distance(landmarks[m[0]], landmarks[m[1]]);
  return v / h;
}

function calculateHeadPitch(landmarks) {
  const h = LANDMARKS.HEAD;
  const topY = landmarks[h.GLABELLA].y;
  const noseY = landmarks[h.NOSE_TIP].y;
  const bottomY = landmarks[h.CHIN].y;

  const totalHeight = bottomY - topY;
  if (totalHeight <= 0) return 0.5;
  return (noseY - topY) / totalHeight;
}


export class VisionDetector {
  constructor() {
    this.landmarker = null;
  }

  async init() {
    // Динамически подгружаем библиотеку по собранному URL из config.js
    const { FaceLandmarker, FilesetResolver } = await import(MEDIAPIPE_URLS.MODULE);
    
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_URLS.WASM);
    this.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MEDIAPIPE_URLS.MODEL,
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numFaces: 1
    });
  }

  analyze(videoElement, timestamp) {
    if (!this.landmarker) return null;

    const results = this.landmarker.detectForVideo(videoElement, timestamp);
    if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
      return { faceDetected: false };
    }

    const landmarks = results.faceLandmarks[0];
    const leftEAR = calculateEAR(landmarks, LANDMARKS.LEFT_EYE);
    const rightEAR = calculateEAR(landmarks, LANDMARKS.RIGHT_EYE);

    return {
      faceDetected: true,
      landmarks,
      ear: (leftEAR + rightEAR) / 2,
      mar: calculateMAR(landmarks),
      headPitch: calculateHeadPitch(landmarks)
    };
  }
}
