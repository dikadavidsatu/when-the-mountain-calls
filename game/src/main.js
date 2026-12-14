// Boot: read the seed (and screenshot scene) from the URL, build the pass,
// render it, and take keyboard turns. No network, no assets, no build step.
import { newGame, act } from './game.js';
import { render } from './render.js';
import { actionForKey } from './input.js';
import { setupShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const seed = seedParam === null ? Math.floor(Math.random() * 90000) + 1 : Number(seedParam) || 1;
const shot = params.get('shot');

const els = {
  map: document.getElementById('map'),
  side: document.getElementById('side'),
  overlay: document.getElementById('overlay'),
  overlayCard: document.getElementById('overlay-card'),
  controls: document.getElementById('controls'),
};

const state = newGame(seed);
if (shot) setupShot(state, shot);
render(state, els);
window.__shotReady = true;

addEventListener('keydown', (event) => {
  if (event.key === 'r' || event.key === 'R') {
    const next = Math.floor(Math.random() * 90000) + 1;
    location.search = `?seed=${next}`;
    return;
  }
  const action = actionForKey(event.key);
  if (state.phase === 'title') {
    state.phase = 'play';
    render(state, els);
    return;
  }
  if (!action) return;
  event.preventDefault();
  act(state, action);
  render(state, els);
});
