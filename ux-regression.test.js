const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function loadVoiceGame() {
  const html = fs.readFileSync("index.html", "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const createElement = () => ({
    style: {}, classList: { add() {}, remove() {}, toggle() {} }, textContent: "", innerHTML: "",
    addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, hasPointerCapture() { return false; }, setPointerCapture() {}, releasePointerCapture() {}
  });
  const canvas = createElement();
  canvas.getContext = () => ({ setTransform() {} });
  elements.set("gameCanvas", canvas);
  ["overlay", "topButtons", "menuBtn", "mobileControls", "toast", "srStatus", "touchWalkBtn", "touchJumpBtn", "restartBtn"]
    .forEach((id) => elements.set(id, createElement()));
  const context = {
    console, performance: { now: () => 0 }, setTimeout: () => 0, requestAnimationFrame: () => 0,
    navigator: {}, CanvasRenderingContext2D: function CanvasRenderingContext2D() {},
    document: { getElementById: (id) => elements.get(id) || createElement() },
    window: { addEventListener() {}, matchMedia: () => ({ matches: false }) }
  };
  context.CanvasRenderingContext2D.prototype = {};
  context.globalThis = context;
  vm.runInNewContext(`${script}\nglobalThis.__voiceGame = { APP_STATE, CONTROL_MODE, audio, game, keys, loadLevel, resetAudioReadings, updateSoundState, getControlSnapshot, updateMechanisms, updatePlayerIntent, applyPhysics, checkHazards, checkGoal, getPlayer: () => player };`, context);
  return context.__voiceGame;
}

function stepKeyboard(game, dt = 1 / 60) {
  const control = game.getControlSnapshot(dt);
  game.updateMechanisms(control, dt);
  game.updatePlayerIntent(control, dt);
  game.applyPhysics(dt);
  game.checkHazards();
  game.checkGoal();
}

test("a loud burst becomes a jump only after the voice ends", () => {
  const game = loadVoiceGame();
  game.resetAudioReadings();
  game.game.frame = 10;
  game.updateSoundState(0.3, 0.12);

  assert.notEqual(game.audio.pulseFrame, 10, "a held loud voice must not jump on its first frame");
  game.audio.pulseFrame = -1;
  game.game.frame = 11;
  game.updateSoundState(0.04, 0.08);
  assert.equal(game.audio.pulseFrame, 11, "a short loud burst should jump when the voice drops back down");
});

test("keyboard fallback clears the walking and first pit lessons", () => {
  const game = loadVoiceGame();
  game.game.controlMode = game.CONTROL_MODE.KEYBOARD;

  game.loadLevel(0);
  game.game.state = game.APP_STATE.PLAYING;
  game.keys.right = true;
  for (let frame = 0; frame < 620 && game.game.state === game.APP_STATE.PLAYING; frame += 1) stepKeyboard(game);
  assert.equal(game.game.state, game.APP_STATE.PASSED, "holding Right should clear the walking lesson");

  const results = [];
  for (let jumpFrame = 220; jumpFrame <= 300; jumpFrame += 5) {
    const attempt = loadVoiceGame();
    attempt.game.controlMode = attempt.CONTROL_MODE.KEYBOARD;
    attempt.loadLevel(1);
    attempt.game.state = attempt.APP_STATE.PLAYING;
    attempt.keys.right = true;
    for (let frame = 0; frame < 620 && attempt.game.state === attempt.APP_STATE.PLAYING; frame += 1) {
      attempt.keys.space = frame >= jumpFrame && frame < jumpFrame + 2;
      stepKeyboard(attempt);
    }
    const player = attempt.getPlayer();
    results.push({ jumpFrame, state: attempt.game.state, x: Math.round(player.x), y: Math.round(player.y) });
  }
  const passes = results.filter((result) => result.state === game.APP_STATE.PASSED);
  assert.ok(passes.length >= 5, `the first pit needs a forgiving jump window: ${JSON.stringify(results)}`);
});

test("level 9 carries a quiet slide past the fake floor", () => {
  const game = loadVoiceGame();
  game.game.controlMode = game.CONTROL_MODE.KEYBOARD;
  game.loadLevel(8);
  game.game.state = game.APP_STATE.PLAYING;
  game.keys.right = true;

  while (game.getPlayer().x < 460 && game.game.state === game.APP_STATE.PLAYING) stepKeyboard(game);
  game.keys.right = false;
  for (let frame = 0; frame < 300 && game.getPlayer().x < 760 && game.game.state === game.APP_STATE.PLAYING; frame += 1) stepKeyboard(game);

  assert.ok(game.getPlayer().x >= 760, `quiet momentum stopped too early at x=${Math.round(game.getPlayer().x)}`);
  game.keys.right = true;
  for (let frame = 0; frame < 420 && game.game.state === game.APP_STATE.PLAYING; frame += 1) stepKeyboard(game);
  assert.equal(game.game.state, game.APP_STATE.PASSED, "speaking again after the fake floor should reach the real finish");
});

test("the final quiet zones ignore soft voices but punish loud ones", () => {
  for (const [levelIndex, playerX] of [[9, 920], [11, 1100]]) {
    const softGame = loadVoiceGame();
    softGame.loadLevel(levelIndex);
    softGame.game.state = softGame.APP_STATE.PLAYING;
    Object.assign(softGame.getPlayer(), { x: playerX, y: 585, grounded: true });
    softGame.updateMechanisms({ rawVoicing: true, isVoicing: true, volume: 0.13, shortPulse: false }, 1 / 60);
    assert.equal(softGame.game.state, softGame.APP_STATE.PLAYING, `level ${levelIndex + 1} should allow a soft voice in its final quiet zone`);

    const loudGame = loadVoiceGame();
    loudGame.loadLevel(levelIndex);
    loudGame.game.state = loudGame.APP_STATE.PLAYING;
    Object.assign(loudGame.getPlayer(), { x: playerX, y: 585, grounded: true });
    loudGame.updateMechanisms({ rawVoicing: true, isVoicing: true, volume: 0.42, shortPulse: false }, 1 / 60);
    assert.equal(loudGame.game.state, loudGame.APP_STATE.FAILED, `level ${levelIndex + 1} should still punish a loud voice in its final quiet zone`);
  }
});
