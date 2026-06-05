// Headless test harness for the Riftborne prototype.
// Loads index.html's <script> under stubbed DOM/Canvas/Audio so game logic can be
// exercised in Node. requestAnimationFrame is a no-op, so update()/render() never auto-run
// and every step is deterministic. Returns { exec(jsSrc) } — eval in the game's top scope.
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function ctxStub() {
  const store = {};
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'createLinearGradient' || p === 'createRadialGradient')
        return () => ({ addColorStop() {} });
      if (p === 'measureText') return () => ({ width: 0 });
      if (p === 'getImageData') return () => ({ data: [] });
      if (p === 'canvas') return { width: 1, height: 1 };
      return () => {};
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}

const VW = 1424, VH = 718;
function el(tag) {
  const e = {
    tag, style: {}, _text: '', _html: '', children: [], dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    set textContent(v) { this._text = String(v); }, get textContent() { return this._text; },
    set innerHTML(v) { this._html = String(v); if (v === '') this.children.length = 0; }, get innerHTML() { return this._html; },
    appendChild(c) { this.children.push(c); return c; },
    removeChild() {}, remove() {},
    querySelector() { return el('div'); }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, right: VW, bottom: VH, width: VW, height: VH }; },
    getContext() { return ctxStub(); },
    getAttribute() { return null; }, setAttribute() {},
    width: VW, height: VH, clientWidth: VW, clientHeight: VH, onclick: null,
  };
  return e;
}

function load() {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('no <script> block found');
  const code = m[1] + '\n;globalThis.__api = { exec: function (s) { return eval(s); } };';

  const elements = {};
  const documentStub = {
    getElementById(id) { return elements[id] || (elements[id] = el(id)); },
    createElement(tag) { return el(tag); },
    addEventListener() {}, removeEventListener() {},
    querySelector() { return el('div'); }, querySelectorAll() { return []; },
    body: el('body'),
  };
  class AudioStub {
    constructor() { this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
    createOscillator() { return { type: '', frequency: { value: 0, linearRampToValueAtTime() {} }, connect() { return { connect() {} }; }, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() { return { connect() {} }; } }; }
    createBuffer() { return { getChannelData() { return new Float32Array(8); } }; }
    createBufferSource() { return { buffer: null, connect() { return { connect() {} }; }, start() {} }; }
  }

  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = documentStub;
  sandbox.console = console;
  sandbox.devicePixelRatio = 1;
  sandbox.innerWidth = VW; sandbox.innerHeight = VH;
  sandbox.AudioContext = AudioStub;
  sandbox.webkitAudioContext = AudioStub;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.cancelAnimationFrame = () => {};
  sandbox.addEventListener = () => {};
  sandbox.removeEventListener = () => {};
  sandbox.setTimeout = () => 0;
  sandbox.clearTimeout = () => {};
  sandbox.Float32Array = Float32Array;
  const store = {};
  sandbox.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'riftborne-game.js' });
  if (!sandbox.__api) throw new Error('game did not expose __api (script error during load?)');
  return sandbox.__api;
}

module.exports = { load };

// CLI: `node harness.js "<js expression>"` prints the JSON result of exec(expr).
// The expression runs in the game's top scope — reference globals directly (units, res, U, ...).
if (require.main === module) {
  const api = load();
  const expr = process.argv[2] || '({ok:true, units:units.length, buildings:buildings.length, game, WW, WH})';
  try {
    console.log(JSON.stringify(api.exec(expr), null, 2));
  } catch (e) {
    console.error('EXEC ERROR:', (e && e.stack) || e);
    process.exit(1);
  }
}
