/*
 * ==============================================================================
 * IYPT 2027 / TYPT 2570 — Problem 8: Dotted Line Trick
 * ESP32 Constant-Velocity Blackboard Rail Controller (NEMA 17 + TMC2209 / A4988)
 * ==============================================================================
 *
 * Wiring (matches PROJECT_SPEC.md):
 *   ESP32 3V3   -> Driver VIO / VDD  (DO NOT connect 5V to VIO!)
 *   ESP32 GND   -> Driver GND (Logic) + 12V Adapter GND (Common Ground)
 *   GPIO 18     -> STEP
 *   GPIO 19     -> DIR
 *   GPIO 21     -> EN  (Enable, Active LOW)
 *   MS1, MS2    -> 3V3 (TMC2209: 1/16 step; A4988: connect MS1, MS2, MS3 -> 3V3)
 *   12V 2A      -> VMOT / GND with 100uF 25V capacitor across VMOT-GND
 *
 * Controls (both work simultaneously, ZERO external libraries required!):
 *   1. Wi-Fi Web UI: Connect phone/PC to Wi-Fi "IYPT8-ChalkRail" (pass: 12345678)
 *                    and open http://192.168.4.1
 *   2. USB Serial Monitor (115200 baud):
 *      v <cm/s>   Set speed (e.g., "v 15")
 *      d <cm>     Set stroke distance (e.g., "d 20")
 *      a <cm/s2>  Set ramp acceleration (e.g., "a 80")
 *      f          Run forward (+DIR)
 *      b          Run backward (-DIR)
 *      cal        Run 10.0 cm calibration check (measure with ruler!)
 *      s          Emergency STOP
 *      e          Toggle motor Enable (Hold / Free hand-slide)
 *      help       Print command list
 *
 * Kinematics (GT2 20T Pulley = 40.0 mm/rev = 4.0 cm/rev):
 *   200 full steps/rev * 16 microsteps = 3,200 steps/rev
 *   STEPS_PER_CM = 3200 / 4.0 = 800 steps/cm
 *   f_step (Hz)  = v (cm/s) * 800
 * ==============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include "driver/gpio.h"

// ======================== USER CONFIGURATION ==================================
#define PIN_STEP          18
#define PIN_DIR           19
#define PIN_EN            21

#define MOTOR_FULL_STEPS  200     // NEMA 17 1.8 deg/step
#define MICROSTEPPING     16      // TMC2209: MS1=HIGH, MS2=HIGH | A4988: MS1=MS2=MS3=HIGH
#define PULLEY_TEETH      20      // GT2 20T
#define BELT_PITCH_MM     2.0f    // GT2 pitch = 2.0 mm

#define INVERT_DIR        false   // Set true if forward/backward is reversed
#define EN_ACTIVE_LOW     true    // TMC2209 & A4988 Enable is Active LOW

#define WIFI_SSID         "IYPT8-ChalkRail"
#define WIFI_PASS         "12345678"

#define MAX_SPEED_CM_S    50.0f   // Safe ceiling on 12V 2A (raise to 80 if using 24V)
#define MAX_DIST_CM       40.0f   // Adjust to match your rail length (24cm for 3-seg, 40cm for 4-seg)
// ==============================================================================

static constexpr float STEPS_PER_CM =
    (MOTOR_FULL_STEPS * (float)MICROSTEPPING) / ((PULLEY_TEETH * BELT_PITCH_MM) / 10.0f);
// Default: 3200 / 4.0 = 800.0 steps/cm

// Motion settings (editable from Web UI or Serial)
float targetSpeedCmS = 15.0f;   // cm/s
float targetDistCm   = 20.0f;   // cm
float accelCmS2      = 80.0f;   // cm/s^2 (trapezoidal soft start/stop)
bool  autoReleaseEn  = true;    // Free motor automatically after finishing a move
bool  motorHeld      = false;

// Real-time ISR motion state (100% pure integer math -> safe in IRAM ISR on ESP32!)
static portMUX_TYPE timerMux = portMUX_INITIALIZER_UNLOCKED;
static hw_timer_t* stepTimer = nullptr;

volatile bool     isRunning      = false;
volatile bool     currentDirFwd  = true;
volatile uint32_t totalSteps     = 0;
volatile uint32_t stepsDone      = 0;
volatile uint32_t rampSteps      = 0;

// Fixed-point Austin ramp delay in (microseconds << 12) for <0.2% ramp symmetry at 45+ cm/s
static constexpr uint8_t  RAMP_SHIFT = 12;
static constexpr uint64_t RAMP_HALF  = (1ULL << (RAMP_SHIFT - 1));
volatile uint64_t cFixed         = 0;
volatile uint64_t cMinFixed      = 0;

// Exact Bresenham cruise period accumulator (0.00% average frequency error!)
volatile uint32_t targetFreqHz   = 12000;
volatile uint32_t cruiseIntUs    = 83;
volatile uint32_t cruiseRem      = 4000;
volatile uint32_t cruiseFracAcc  = 0;

volatile bool     moveJustEnded  = false;

WebServer server(80);

// ------------------------ Core 2.x & 3.x Timer Wrappers -----------------------
static inline void IRAM_ATTR setTimerIntervalUs(uint32_t us) {
  if (us < 15) us = 15; // Safety guard (~66 kHz max)
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  timerAlarm(stepTimer, us, true, 0);
#else
  timerAlarmWrite(stepTimer, us, true);
#endif
}

static void startStepTimer(uint32_t firstUs) {
  if (firstUs < 15) firstUs = 15;
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  timerWrite(stepTimer, 0);
  timerAlarm(stepTimer, firstUs, true, 0);
  timerStart(stepTimer);
#else
  timerWrite(stepTimer, 0);
  timerAlarmWrite(stepTimer, firstUs, true);
  timerAlarmEnable(stepTimer);
#endif
}

static void stopStepTimer() {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  timerStop(stepTimer);
#else
  timerAlarmDisable(stepTimer);
#endif
}

static inline void setDriverEnable(bool enable) {
  motorHeld = enable;
  digitalWrite(PIN_EN, EN_ACTIVE_LOW ? (enable ? LOW : HIGH) : (enable ? HIGH : LOW));
}

// ------------------------ Hardware Timer Stepper ISR --------------------------
void IRAM_ATTR onStepTimer() {
  if (!isRunning) return;

  // 1. Emit crisp ~2.5 us STEP pulse (IRAM-safe across ESP32 / S2 / S3 / C3)
  gpio_set_level((gpio_num_t)PIN_STEP, 1);
  // Short inline nop delay (~2 us @ 240 MHz -> exceeds TMC2209 0.1us & A4988 1.0us min pulse)
  for (volatile int i = 0; i < 60; i++) { __asm__ __volatile__("nop"); }
  gpio_set_level((gpio_num_t)PIN_STEP, 0);

  uint32_t done = stepsDone + 1;
  stepsDone = done;

  uint32_t tot = totalSteps;
  if (done >= tot) {
    isRunning = false;
    moveJustEnded = true;
    return;
  }

  // 2. Compute next step interval (pure integer math: Accel -> Exact Cruise -> Decel)
  uint32_t rSteps = rampSteps;
  uint32_t remain = tot - done;
  uint32_t nextUs;

  if (done < rSteps) {
    // Acceleration ramp (Austin 12-bit fixed-point integer approximation)
    uint64_t c = cFixed;
    uint64_t dec = (2ULL * c) / (4ULL * (uint64_t)done + 1ULL);
    c = (c > dec) ? (c - dec) : cMinFixed;
    if (c < cMinFixed) c = cMinFixed;
    cFixed = c;
    nextUs = (uint32_t)((c + RAMP_HALF) >> RAMP_SHIFT);
  } else if (remain <= rSteps) {
    // Deceleration ramp (mirror of acceleration)
    uint64_t c = cFixed;
    uint32_t m = remain;
    uint64_t denom = (m > 0) ? (4ULL * (uint64_t)m - 1ULL) : 1ULL;
    c = c + (2ULL * c) / denom;
    cFixed = c;
    nextUs = (uint32_t)((c + RAMP_HALF) >> RAMP_SHIFT);
  } else {
    // Pure constant-velocity cruise with exact Bresenham fractional accumulator
    cFixed = cMinFixed;
    uint32_t acc = cruiseFracAcc + cruiseRem;
    nextUs = cruiseIntUs;
    if (acc >= targetFreqHz) {
      acc -= targetFreqHz;
      nextUs += 1;
    }
    cruiseFracAcc = acc;
  }

  setTimerIntervalUs(nextUs);
}

// ------------------------ Motion Planner --------------------------------------
void emergencyStop() {
  portENTER_CRITICAL(&timerMux);
  isRunning = false;
  portEXIT_CRITICAL(&timerMux);
  stopStepTimer();
  if (autoReleaseEn) setDriverEnable(false);
  Serial.println("[STOP] Motor halted.");
}

void startMove(float distCm, float speedCmS, float accCmS2, bool forward) {
  if (isRunning) emergencyStop();

  distCm   = constrain(distCm, 0.2f, MAX_DIST_CM);
  speedCmS = constrain(speedCmS, 0.5f, MAX_SPEED_CM_S);
  accCmS2  = constrain(accCmS2, 5.0f, 400.0f);

  uint32_t steps = (uint32_t)lroundf(distCm * STEPS_PER_CM);
  if (steps < 2) return;

  uint32_t freqHz = (uint32_t)lroundf(speedCmS * STEPS_PER_CM);
  if (freqHz < 50) freqHz = 50;

  float accelStepsS2 = accCmS2 * STEPS_PER_CM;

  // Steps required to accelerate from 0 to target speed: N = v^2 / (2a)
  uint32_t rSteps = (uint32_t)lroundf(((float)freqHz * (float)freqHz) / (2.0f * accelStepsS2));
  if (rSteps < 1) rSteps = 1;
  if (rSteps > steps / 2) rSteps = steps / 2; // Triangular profile if move is short

  // First step delay c0 (Austin): 0.676 * 1e6 * sqrt(2 / a)
  float c0Us = 676000.0f * sqrtf(2.0f / accelStepsS2);
  if (c0Us > 250000.0f) c0Us = 250000.0f;

  uint64_t c0Fix   = (uint64_t)llround((double)c0Us * (double)(1ULL << RAMP_SHIFT));
  uint64_t cMinFix = (uint64_t)llround((1000000.0 * (double)(1ULL << RAMP_SHIFT)) / (double)freqHz);
  if (c0Fix < cMinFix) c0Fix = cMinFix;

  // Direction & Enable
  bool dirPinState = INVERT_DIR ? !forward : forward;
  digitalWrite(PIN_DIR, dirPinState ? HIGH : LOW);
  setDriverEnable(true);
  delayMicroseconds(50); // Driver wake-up settle time

  portENTER_CRITICAL(&timerMux);
  currentDirFwd = forward;
  totalSteps    = steps;
  stepsDone     = 0;
  rampSteps     = rSteps;
  targetFreqHz  = freqHz;
  cruiseIntUs   = 1000000UL / freqHz;
  cruiseRem     = 1000000UL % freqHz;
  cruiseFracAcc = 0;
  cFixed        = c0Fix;
  cMinFixed     = cMinFix;
  moveJustEnded = false;
  isRunning     = true;
  portEXIT_CRITICAL(&timerMux);

  uint32_t firstUs = (uint32_t)((c0Fix + RAMP_HALF) >> RAMP_SHIFT);
  startStepTimer(firstUs);

  float cruiseCm = (steps > 2 * rSteps) ? ((steps - 2 * rSteps) / STEPS_PER_CM) : 0.0f;
  Serial.printf("[RUN] dir=%s | v=%.2f cm/s (%lu Hz) | dist=%.2f cm (%lu steps) | cruise=%.2f cm\n",
                forward ? "FWD(+)" : "REV(-)", speedCmS, (unsigned long)freqHz,
                distCm, (unsigned long)steps, cruiseCm);
}

// ------------------------ Embedded Web Dashboard ------------------------------
const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>IYPT #8 — Chalk Rail Controller</title>
<style>
  :root{--bg:#0f172a;--card:#1e293b;--bd:#334155;--fg:#f8fafc;--mut:#94a3b8;--pri:#38bdf8;--grn:#10b981;--red:#ef4444;--amb:#f59e0b}
  *{box-sizing:border-box}
  body{margin:0;padding:14px;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,sans-serif}
  .wrap{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
  .card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:14px}
  h1{margin:0 0 4px;font-size:18px;color:var(--pri)}
  .sub{font-size:12px;color:var(--mut)}
  .grid5{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:8px}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
  button{border:1px solid var(--bd);background:#0f172a;color:var(--fg);padding:11px 6px;border-radius:9px;font-size:14px;font-weight:700;cursor:pointer}
  button:active{transform:scale(0.98)}
  .preset.on{background:#0c4a6e;border-color:var(--pri);color:#e0f2fe}
  .btn-go{background:var(--grn);border-color:var(--grn);color:#052e16}
  .btn-rev{background:var(--pri);border-color:var(--pri);color:#082f49}
  .btn-stop{background:var(--red);border-color:var(--red);color:#fff;font-size:16px;padding:14px}
  .btn-amb{background:#451a03;border-color:var(--amb);color:#fef3c7}
  label{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--mut);margin:8px 0 4px}
  input[type=number]{width:92px;background:#0f172a;border:1px solid var(--bd);color:var(--fg);border-radius:7px;padding:6px 8px;font-size:15px;font-family:monospace;text-align:right}
  .kv{display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px solid rgba(51,65,85,.5)}
  .kv:last-child{border:none}
  .kv b{font-family:monospace;color:var(--fg)}
  .bar-bg{height:10px;background:#0f172a;border-radius:99px;overflow:hidden;margin-top:8px}
  .bar-fg{height:100%;width:0%;background:var(--pri);transition:width .12s}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>IYPT #8 — Dotted Line Rail</h1>
    <div class="sub">ESP32 Hardware Timer · GT2 20T · 1/16 Microstep (800 steps/cm)</div>
  </div>

  <div class="card">
    <div class="sub">ความเร็วทดลองด่วน (cm/s)</div>
    <div class="grid5" id="presets">
      <button class="preset" onclick="setV(5)">5</button>
      <button class="preset" onclick="setV(10)">10</button>
      <button class="preset" onclick="setV(15)">15</button>
      <button class="preset" onclick="setV(20)">20</button>
      <button class="preset" onclick="setV(25)">25</button>
    </div>

    <label>ความเร็ว v (cm/s) <input id="v" type="number" step="0.5" min="0.5" max="50" value="15" oninput="syncCalc()"/></label>
    <label>ระยะวิ่งต่อรอบ (cm) <input id="d" type="number" step="1" min="1" max="40" value="20" oninput="syncCalc()"/></label>
    <label>ความเร่ง Ramp (cm/s²) <input id="a" type="number" step="10" min="10" max="300" value="80" oninput="syncCalc()"/></label>
  </div>

  <div class="card">
    <div class="grid2">
      <button class="btn-go" onclick="cmd('/run?dir=1')">▶ เดินหน้า (+)</button>
      <button class="btn-rev" onclick="cmd('/run?dir=0')">◀ ถอยหลัง (-)</button>
    </div>
    <div style="margin-top:8px">
      <button class="btn-stop" style="width:100%" onclick="cmd('/stop')">■ STOP ฉุกเฉิน</button>
    </div>
    <div class="grid2">
      <button class="btn-amb" onclick="cmd('/cal')">คาลิเบรต 10.0 cm</button>
      <button id="enBtn" onclick="cmd('/toggle_en')">ปลดล็อกมือหมุน</button>
    </div>
    <div class="bar-bg"><div id="prog" class="bar-fg"></div></div>
  </div>

  <div class="card">
    <div class="kv"><span>สถานะมอเตอร์:</span><b id="stRun">IDLE</b></div>
    <div class="kv"><span>ความถี่ STEP:</span><b id="stHz">12,000 Hz</b></div>
    <div class="kv"><span>ช่วงความเร็วคงที่ (Cruise):</span><b id="stCruise">17.19 cm (1.15 s)</b></div>
    <div class="kv"><span>ความคืบหน้า:</span><b id="stPos">0.00 / 20.00 cm</b></div>
  </div>
</div>

<script>
const $ = id => document.getElementById(id);
let spc = 800;
function setV(val){ $('v').value = val; syncCalc(); }
function syncCalc(){
  const v = +$('v').value || 15, d = +$('d').value || 20, a = +$('a').value || 80;
  document.querySelectorAll('.preset').forEach(b => b.classList.toggle('on', +b.textContent === v));
  const hz = Math.round(v * spc);
  const rampCm = (v * v) / (2 * a);
  const cruiseCm = Math.max(0, d - 2 * rampCm);
  const cruiseS = cruiseCm / v;
  $('stHz').textContent = hz.toLocaleString() + ' Hz';
  $('stCruise').textContent = cruiseCm.toFixed(2) + ' cm (' + cruiseS.toFixed(2) + ' s)';
}
async function cmd(path){
  const q = `v=${encodeURIComponent($('v').value)}&d=${encodeURIComponent($('d').value)}&a=${encodeURIComponent($('a').value)}`;
  const sep = path.includes('?') ? '&' : '?';
  await fetch(path + sep + q);
  poll();
}
async function poll(){
  try {
    const r = await (await fetch('/status')).json();
    if (r.spc && r.spc !== spc) { spc = r.spc; syncCalc(); }
    $('stRun').textContent = r.running ? (r.fwd ? 'RUNNING (+)' : 'RUNNING (-)') : (r.held ? 'HOLDING' : 'FREE (IDLE)');
    $('stRun').style.color = r.running ? '#10b981' : '#94a3b8';
    $('enBtn').textContent = r.held ? 'ปลดล็อกมือหมุน (Free)' : 'ล็อกแกนมอเตอร์ (Hold)';
    const pct = r.total > 0 ? Math.min(100, (r.done / r.total) * 100) : 0;
    $('prog').style.width = pct.toFixed(1) + '%';
    $('stPos').textContent = (r.done / spc).toFixed(2) + ' / ' + (r.total / spc).toFixed(2) + ' cm';
  } catch(e){}
}
syncCalc();
setInterval(poll, 250);
</script>
</body>
</html>
)rawliteral";

// ------------------------ HTTP Route Handlers ---------------------------------
void readWebParams() {
  if (server.hasArg("v")) targetSpeedCmS = constrain(server.arg("v").toFloat(), 0.5f, MAX_SPEED_CM_S);
  if (server.hasArg("d")) targetDistCm   = constrain(server.arg("d").toFloat(), 0.2f, MAX_DIST_CM);
  if (server.hasArg("a")) accelCmS2      = constrain(server.arg("a").toFloat(), 5.0f, 400.0f);
}

void handleRoot() { server.send_P(200, "text/html", INDEX_HTML); }

void handleRun() {
  readWebParams();
  bool fwd = server.hasArg("dir") ? (server.arg("dir").toInt() != 0) : true;
  startMove(targetDistCm, targetSpeedCmS, accelCmS2, fwd);
  server.send(200, "text/plain", "OK");
}

void handleCal() {
  startMove(10.0f, 5.0f, 50.0f, true);
  server.send(200, "text/plain", "CAL 10cm");
}

void handleStop() {
  emergencyStop();
  server.send(200, "text/plain", "STOPPED");
}

void handleToggleEn() {
  if (!isRunning) setDriverEnable(!motorHeld);
  server.send(200, "text/plain", motorHeld ? "HELD" : "FREE");
}

void handleStatus() {
  portENTER_CRITICAL(&timerMux);
  bool run = isRunning;
  bool fwd = currentDirFwd;
  uint32_t done = stepsDone;
  uint32_t tot  = totalSteps;
  portEXIT_CRITICAL(&timerMux);

  char json[192];
  snprintf(json, sizeof(json),
           "{\"running\":%s,\"fwd\":%s,\"held\":%s,\"done\":%lu,\"total\":%lu,\"spc\":%.2f}",
           run ? "true" : "false", fwd ? "true" : "false", motorHeld ? "true" : "false",
           (unsigned long)done, (unsigned long)tot, STEPS_PER_CM);
  server.send(200, "application/json", json);
}

// ------------------------ USB Serial CLI --------------------------------------
void printHelp() {
  Serial.println("\n=== IYPT #8 Chalk Rail CLI ===");
  Serial.println("  v <cm/s>   Set speed (e.g. v 15)");
  Serial.println("  d <cm>     Set distance (e.g. d 20)");
  Serial.println("  a <cm/s2>  Set accel ramp (e.g. a 80)");
  Serial.println("  f / b      Run Forward / Backward");
  Serial.println("  cal        Run 10.0 cm calibration test");
  Serial.println("  s          Emergency STOP");
  Serial.println("  e          Toggle Motor Hold / Free");
  Serial.printf ("Current: v=%.1f cm/s | d=%.1f cm | a=%.0f cm/s2 | WiFi: %s (192.168.4.1)\n",
                 targetSpeedCmS, targetDistCm, accelCmS2, WIFI_SSID);
}

void handleSerial() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.length() == 0) return;

  char cmd = tolower(line[0]);
  float val = line.substring(1).toFloat();

  if (line.equalsIgnoreCase("cal")) {
    startMove(10.0f, 5.0f, 50.0f, true);
  } else if (line.equalsIgnoreCase("help")) {
    printHelp();
  } else if (cmd == 'v' && val > 0) {
    targetSpeedCmS = constrain(val, 0.5f, MAX_SPEED_CM_S);
    Serial.printf("Speed = %.2f cm/s (%.0f Hz)\n", targetSpeedCmS, targetSpeedCmS * STEPS_PER_CM);
  } else if (cmd == 'd' && val > 0) {
    targetDistCm = constrain(val, 0.2f, MAX_DIST_CM);
    Serial.printf("Distance = %.2f cm\n", targetDistCm);
  } else if (cmd == 'a' && val > 0) {
    accelCmS2 = constrain(val, 5.0f, 400.0f);
    Serial.printf("Accel = %.1f cm/s^2\n", accelCmS2);
  } else if (cmd == 'f') {
    startMove(targetDistCm, targetSpeedCmS, accelCmS2, true);
  } else if (cmd == 'b') {
    startMove(targetDistCm, targetSpeedCmS, accelCmS2, false);
  } else if (cmd == 's') {
    emergencyStop();
  } else if (cmd == 'e') {
    if (!isRunning) {
      setDriverEnable(!motorHeld);
      Serial.printf("Motor %s\n", motorHeld ? "LOCKED (HOLD)" : "RELEASED (FREE)");
    }
  } else {
    printHelp();
  }
}

// ------------------------ Setup & Loop ----------------------------------------
void setup() {
  Serial.begin(115200);
  pinMode(PIN_STEP, OUTPUT);
  pinMode(PIN_DIR, OUTPUT);
  pinMode(PIN_EN, OUTPUT);
  digitalWrite(PIN_STEP, LOW);
  digitalWrite(PIN_DIR, LOW);
  setDriverEnable(false); // Start released so user can position blackboard by hand

  // Configure 1 MHz (1 us) hardware timer — works on both ESP32 Core 2.x and 3.x
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  stepTimer = timerBegin(1000000);
  timerAttachInterrupt(stepTimer, &onStepTimer);
  timerStop(stepTimer);
#else
  stepTimer = timerBegin(0, 80, true);
  timerAttachInterrupt(stepTimer, &onStepTimer, true);
  timerAlarmDisable(stepTimer);
#endif

  // Start standalone Wi-Fi AP (no router or internet needed!)
  WiFi.mode(WIFI_AP);
  WiFi.softAP(WIFI_SSID, WIFI_PASS);

  server.on("/", handleRoot);
  server.on("/run", handleRun);
  server.on("/cal", handleCal);
  server.on("/stop", handleStop);
  server.on("/toggle_en", handleToggleEn);
  server.on("/status", handleStatus);
  server.begin();

  Serial.println("\n[READY] IYPT #8 Chalk Rail Controller");
  Serial.printf("[WiFi]  SSID: %s | PASS: %s | URL: http://%s\n",
                WIFI_SSID, WIFI_PASS, WiFi.softAPIP().toString().c_str());
  printHelp();
}

void loop() {
  server.handleClient();
  handleSerial();

  if (moveJustEnded) {
    moveJustEnded = false;
    stopStepTimer();
    if (autoReleaseEn) setDriverEnable(false);
    Serial.printf("[DONE] Completed %lu steps (%.2f cm)\n",
                  (unsigned long)stepsDone, stepsDone / STEPS_PER_CM);
  }
}
