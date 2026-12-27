import { DEFAULTS, PROFILES, LANDMARKS, loadSettings, saveSetting } from "./config.js";
import { soundEngine } from "./audio.js";
import { VisionDetector } from "./vision.js";

const ui = {
  video: document.getElementById("webcam"),
  canvas: document.getElementById("overlay"),
  ctx: document.getElementById("overlay").getContext("2d"),
  badge: document.getElementById("status-badge"),
  earText: document.getElementById("ear-text"),
  marText: document.getElementById("mar-text"),
  fatigueText: document.getElementById("fatigue-text"),
  restAlert: document.getElementById("rest-alert"),
  ackRestBtn: document.getElementById("ack-rest-btn"),
  startBtn: document.getElementById("start-btn"),
  stealthBtn: document.getElementById("stealth-btn"),
  stealthOverlay: document.getElementById("stealth-overlay"),
  profileSelect: document.getElementById("profile-select"),
  cameraSelect: document.getElementById("camera-select"),
  timeSlider: document.getElementById("time-slider"),
  earSlider: document.getElementById("ear-slider"),
  timeVal: document.getElementById("time-val"),
  earVal: document.getElementById("ear-val")
};

const saved = loadSettings();
const state = {
  profileKey: saved.profile,
  activeProfile: PROFILES[saved.profile] || PROFILES.HIGH,
  alarmDelayMs: parseFloat(saved.delaySec) * 1000,
  earThreshold: parseFloat(saved.earThreshold),
  isRunning: false,
  isStealth: false,
  lastProcessTime: 0,
  closedStartTime: null,
  isAlarmTriggering: false,
  yawnStartTime: null,
  isYawningNow: false,
  yawnTimestamps: [],
  sleepTimestamps: [], // История срабатываний сирены
  criticalRestRequired: false,
  restReminderTimer: null
};

const detector = new VisionDetector();

function setupUI() {
  ui.profileSelect.value = state.profileKey;
  ui.timeSlider.value = saved.delaySec;
  ui.timeVal.textContent = saved.delaySec;
  ui.earSlider.value = saved.earThreshold;
  ui.earVal.textContent = saved.earThreshold;

  ui.profileSelect.onchange = (e) => {
    state.profileKey = e.target.value;
    state.activeProfile = PROFILES[state.profileKey];
    saveSetting("dg_profile", state.profileKey);
  };

  ui.timeSlider.oninput = (e) => {
    state.alarmDelayMs = parseFloat(e.target.value) * 1000;
    ui.timeVal.textContent = e.target.value;
    saveSetting("dg_delay", e.target.value);
  };

  ui.earSlider.oninput = (e) => {
    state.earThreshold = parseFloat(e.target.value);
    ui.earVal.textContent = e.target.value;
    saveSetting("dg_ear", e.target.value);
  };

  ui.stealthBtn.onclick = () => {
    if (state.criticalRestRequired) return;
    state.isStealth = true;
    ui.stealthOverlay.classList.remove("hidden");
    ui.ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height);
  };

  ui.stealthOverlay.ondblclick = () => {
    state.isStealth = false;
    ui.stealthOverlay.classList.add("hidden");
  };

  // Сброс экрана критической усталости водителем
  ui.ackRestBtn.onclick = () => {
    state.criticalRestRequired = false;
    state.sleepTimestamps = [];
    ui.restAlert.classList.add("hidden");
    ui.fatigueText.textContent = `Сработок сна (15м): 0 / ${DEFAULTS.SLEEP_LIMIT}`;
    if (state.restReminderTimer) {
      clearInterval(state.restReminderTimer);
      state.restReminderTimer = null;
    }
  };

  ui.startBtn.onclick = startMonitoring;
}

async function populateCameras() {
  try {
    const tempStream = await navigator.mediaDevices.getUserMedia({ video: true });
    tempStream.getTracks().forEach((t) => t.stop());

    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === "videoinput");

    ui.cameraSelect.innerHTML = "";
    videoInputs.forEach((device, i) => {
      const opt = document.createElement("option");
      opt.value = device.deviceId;
      opt.text = device.label || `Камера ${i + 1}`;
      if (device.label.toLowerCase().includes("front")) opt.selected = true;
      ui.cameraSelect.appendChild(opt);
    });
  } catch (err) {}
}

async function startMonitoring() {
  await soundEngine.unlock();

  try {
    if ("wakeLock" in navigator) {
      await navigator.wakeLock.request("screen");
    }
  } catch (err) {}

  const prof = state.activeProfile;
  const deviceId = ui.cameraSelect.value;
  const constraints = {
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
      width: { ideal: prof.VIDEO_WIDTH },
      height: { ideal: prof.VIDEO_HEIGHT },
      frameRate: { max: prof.MAX_FPS }
    }
  };

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  ui.video.srcObject = stream;
  ui.video.onloadeddata = () => {
    state.isRunning = true;
    ui.startBtn.disabled = true;
    ui.profileSelect.disabled = true;
    ui.cameraSelect.disabled = true;
    ui.stealthBtn.disabled = false;
    loop();
  };
}

function triggerCriticalRestWarning() {
  if (state.criticalRestRequired) return;
  state.criticalRestRequired = true;
  state.isStealth = false;
  ui.stealthOverlay.classList.add("hidden");
  ui.restAlert.classList.remove("hidden");

  // Настойчивое звуковое напоминание каждые 5 секунд, пока водитель не нажмет кнопку
  soundEngine.playYawnBeep(true);
  state.restReminderTimer = setInterval(() => {
    if (state.criticalRestRequired && !state.isAlarmTriggering) {
      soundEngine.playYawnBeep(true);
    }
  }, 5000);
}

function drawOverlay(landmarks, ear, mar) {
  ui.canvas.width = ui.video.videoWidth;
  ui.canvas.height = ui.video.videoHeight;
  ui.ctx.clearRect(0, 0, ui.canvas.width, ui.canvas.height);

  ui.earText.textContent = `Глаза: ${ear.toFixed(2)}`;
  ui.marText.textContent = `Рот: ${mar.toFixed(2)} | Зевков: ${state.yawnTimestamps.length}`;
  ui.fatigueText.textContent = `Сработок сна (15м): ${state.sleepTimestamps.length} / ${DEFAULTS.SLEEP_LIMIT}`;

  ui.ctx.fillStyle = ear < state.earThreshold ? "#ef4444" : "#10b981";
  [...LANDMARKS.LEFT_EYE, ...LANDMARKS.RIGHT_EYE].forEach((idx) => {
    ui.ctx.beginPath();
    ui.ctx.arc(landmarks[idx].x * ui.canvas.width, landmarks[idx].y * ui.canvas.height, 2.5, 0, 2 * Math.PI);
    ui.ctx.fill();
  });
}

function loop() {
  if (!state.isRunning) return;

  const nowPerf = performance.now();
  if (nowPerf - state.lastProcessTime >= state.activeProfile.FRAME_INTERVAL_MS) {
    state.lastProcessTime = nowPerf;
    const analysis = detector.analyze(ui.video, nowPerf);

    if (analysis && analysis.faceDetected) {
      const { landmarks, ear, mar } = analysis;
      const now = Date.now();

      // Очищаем устаревшие события (зевки > 10 мин, сон > 15 мин)
      state.yawnTimestamps = state.yawnTimestamps.filter((t) => now - t < DEFAULTS.YAWN_WINDOW_MS);
      state.sleepTimestamps = state.sleepTimestamps.filter((t) => now - t < DEFAULTS.SLEEP_WINDOW_MS);

      if (!state.isStealth) drawOverlay(landmarks, ear, mar);

      // 1. Контроль зевоты
      if (mar > DEFAULTS.MAR_THRESHOLD) {
        if (!state.yawnStartTime) state.yawnStartTime = nowPerf;
        if (nowPerf - state.yawnStartTime > DEFAULTS.YAWN_DURATION_MS && !state.isYawningNow) {
          state.isYawningNow = true;
          state.yawnTimestamps.push(now);
          soundEngine.playYawnBeep(state.yawnTimestamps.length >= DEFAULTS.YAWN_LIMIT);
        }
      } else {
        state.yawnStartTime = null;
        state.isYawningNow = false;
      }

      // 2. Контроль сна (закрытие глаз)
      if (ear < state.earThreshold) {
        if (!state.closedStartTime) state.closedStartTime = nowPerf;
        if (nowPerf - state.closedStartTime > state.alarmDelayMs) {
          // Фиксируем новый эпизод засыпания один раз за сработку
          if (!state.isAlarmTriggering) {
            state.isAlarmTriggering = true;
            state.sleepTimestamps.push(now);
            if (state.sleepTimestamps.length >= DEFAULTS.SLEEP_LIMIT) {
              triggerCriticalRestWarning();
            }
          }

          ui.badge.textContent = "⚠️ ПРОСНИСЬ! ОПАСНОСТЬ!";
          ui.badge.className = "badge badge-danger";
          soundEngine.startSiren(() => {
            document.body.classList.add("alarm-active");
            state.isStealth = false;
            ui.stealthOverlay.classList.add("hidden");
          });
        }
      } else {
        state.closedStartTime = null;
        state.isAlarmTriggering = false;
        soundEngine.stopSiren(() => document.body.classList.remove("alarm-active"));

        if (!state.isStealth) {
          if (state.yawnTimestamps.length >= DEFAULTS.YAWN_LIMIT) {
            ui.badge.textContent = "☕ Усталость! Пора отдохнуть";
            ui.badge.className = "badge badge-init";
          } else {
            ui.badge.textContent = "✅ Водитель в норме";
            ui.badge.className = "badge badge-safe";
          }
        }
      }
    } else if (!state.isStealth) {
      ui.badge.textContent = "🔍 Лицо не найдено";
      ui.badge.className = "badge badge-init";
    }
  }

  requestAnimationFrame(loop);
}

(async function bootstrap() {
  setupUI();
  await populateCameras();
  await detector.init();
  ui.badge.textContent = "Готов к запуску";
  ui.startBtn.disabled = false;
})();
