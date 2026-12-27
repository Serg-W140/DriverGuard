export const PROFILES = {
  HIGH: {
    FRAME_INTERVAL_MS: 33,
    VIDEO_WIDTH: 640,
    VIDEO_HEIGHT: 480,
    MAX_FPS: 30
  },
  LITE: {
    FRAME_INTERVAL_MS: 125,
    VIDEO_WIDTH: 320,
    VIDEO_HEIGHT: 240,
    MAX_FPS: 15
  }
};

export const DEFAULTS = {
  PROFILE: "HIGH",
  ALARM_DELAY_SEC: "1.0",
  EAR_THRESHOLD: "0.24",
  MAR_THRESHOLD: 0.65,
  YAWN_DURATION_MS: 1800,
  YAWN_WINDOW_MS: 10 * 60 * 1000, // 10 минут
  YAWN_LIMIT: 3,
  // Правила критической усталости (сон)
  SLEEP_WINDOW_MS: 15 * 60 * 1000, // 15 минут
  SLEEP_LIMIT: 3                   // 3 сработки сирены -> требование остановиться
};

export const LANDMARKS = {
  LEFT_EYE: [362, 385, 387, 263, 373, 380],
  RIGHT_EYE: [33, 160, 158, 133, 153, 144],
  MOUTH: [61, 291, 13, 14]
};

const CDN_HOST = ["https://", "cdn.", "jsdelivr.", "net"].join("");
const PKG_PATH = "/npm/@mediapipe/tasks-vision@0.10.14";

const STORAGE_HOST = ["https://", "storage.", "googleapis.", "com"].join("");
const MODEL_PATH = "/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export const MEDIAPIPE_URLS = {
  MODULE: CDN_HOST + PKG_PATH,
  WASM: CDN_HOST + PKG_PATH + "/wasm",
  MODEL: STORAGE_HOST + MODEL_PATH
};

export function loadSettings() {
  return {
    profile: localStorage.getItem("dg_profile") || DEFAULTS.PROFILE,
    delaySec: localStorage.getItem("dg_delay") || DEFAULTS.ALARM_DELAY_SEC,
    earThreshold: localStorage.getItem("dg_ear") || DEFAULTS.EAR_THRESHOLD
  };
}

export function saveSetting(key, value) {
  localStorage.setItem(key, value);
}
