// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, countdown + race, paused and
// results. Mouse clicks hit the buttons the renderer lays out.
//
// ?seed=N fixes the rivals' jitter. ?shot=start|corner|drift|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, BEST_RESULT_KEY, GAME_NAME, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP, PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function bestResultLabel() {
  const v = readBest(BEST_RESULT_KEY);
  return v ? `P${v}` : '';
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, bestResultLabel());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestLap = readBest(BEST_KEY);
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownSecond = 4;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startCountdown();
    screen = SCREEN_PLAY;
    lastCountdownSecond = 4;
    announce(`${GAME_NAME}. Lights out — go!`);
  }

  function toTitle() {
    world.reset();
    screen = SCREEN_TITLE;
    announce(`${GAME_NAME}. Press Space or click Start Race.`);
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const player = world.player;
    if (player.bestLapMs && (!bestLap || player.bestLapMs < bestLap)) {
      bestLap = player.bestLapMs;
      saveBest(BEST_KEY, bestLap);
    }
    const mine = world.results.find((r) => r.name === player.def.name);
    if (mine) saveBest(BEST_RESULT_KEY, mine.position);
    audio.fanfare();
    announce(`Race over. You finished P${mine ? mine.position : '?'}. Best lap ${player.bestLapMs ? (player.bestLapMs / 1000).toFixed(3) : '--'} seconds.`);
  }

  function hitButton(click) {
    if (!click) return false;
    for (const b of renderer.buttons()) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) return b.id;
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions || click) audio.unlock();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      startRace();
      return;
    }
    if (screen === SCREEN_TITLE) {
      const hit = hitButton(click);
      if (actions & ACTION_CONFIRM || hit === 'start') startRace();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      const hit = hitButton(click);
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || hit === 'resume') {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    } else if (screen === SCREEN_OVER) {
      const hit = hitButton(click);
      if (hit === 'again' || (actions & ACTION_CONFIRM && !click)) startRace();
      else if (hit === 'title') toTitle();
    }
  }

  function step() {
    if (world.phase === PHASE_COUNTDOWN) {
      const second = Math.ceil(world.countdownMs / 1000);
      if (second !== lastCountdownSecond && second >= 1 && second <= 3) {
        audio.countdownTick(false);
        lastCountdownSecond = second;
      }
    }
    const events = world.step({ throttle: input.throttle(), steer: input.steer() }, STEP);
    if (world.phase === PHASE_RACE && lastCountdownSecond !== 0) {
      audio.countdownTick(true);
      lastCountdownSecond = 0;
    }
    if (events & EVENT_LAP) audio.lapChime();
    if (events & EVENT_FINISH || world.phase === PHASE_RESULTS) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const racing = screen === SCREEN_PLAY && world.phase === PHASE_RACE;
    audio.update(world.player.speed * 0.55, world.player.drift, racing);
    renderer.draw(world, screen, bestLap, bestResultLabel());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce(`${GAME_NAME}. Press Space or click Start Race.`);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
