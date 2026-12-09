import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCrew} from './crew.mjs';

function speechMock(t, voices) {
  const orig = ['speechSynthesis', 'SpeechSynthesisUtterance']
    .map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const spy = {lines: [], cancels: 0, getVoices() { return voices; },
    speak(utterance) { this.lines.push(utterance); this.speaking = true; },
    cancel() { this.cancels++; this.speaking = false; },
  };
  globalThis.speechSynthesis = spy;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  t.after(() => {
    for (const [name, d] of orig) if (d) Object.defineProperty(globalThis, name, d); else delete globalThis[name];
  });
  return spy;
}

test('subtitle events stay available muted; cooldown, bounded history, reset', () => {
  let now = 0;
  const seen = [];
  const crew = createCrew({now: () => now, onLine: line => seen.push(line)});
  crew.setMuted(true);
  assert.equal(crew.announce('toString'), null);
  const line = crew.announce('ready');
  assert.equal(line.speaker, 'Helm');
  assert.equal(line.at, 0);
  assert.equal(crew.announce('ready'), null);
  now = 9000;
  assert.ok(crew.announce('ready'));
  for (let i = 0; i < 60; i++) {
    now += 15000;
    crew.announce('beacon');
  }
  assert.equal(seen.length, 62);
  assert.equal(crew.history.length, 50);
  crew.reset();
  assert.equal(crew.history.length, 0);
  assert.ok(crew.announce('beacon'));
});

test('voice opt-in, priority interruption, stale callback, clamp, mute and reset', t => {
  const voice = {name: 'English offline', lang: 'en-US', localService: true};
  const spy = speechMock(t, [voice]);
  const crew = createCrew();
  crew.announce('beacon');
  assert.equal(spy.lines.length, 0);
  crew.setVoice(true);
  crew.setVolume(9);
  crew.announce('ready');
  assert.equal(spy.lines[0].voice, voice);
  assert.equal(spy.lines[0].volume, 1);
  crew.announce('dock');
  assert.equal(spy.cancels, 1);
  spy.lines[0].onend(); // Old utterance cannot clear the active one.
  crew.announce('heat');
  assert.equal(spy.lines.length, 2);
  crew.announce('failure');
  assert.equal(spy.cancels, 2);
  assert.equal(spy.lines.length, 3);
  crew.setMuted(true);
  assert.equal(spy.cancels, 3);
  crew.announce('escape');
  assert.equal(spy.lines.length, 3);
  assert.equal(crew.history.at(-1).key, 'escape');
  crew.reset();
  crew.setMuted(false);
  crew.setVolume(-3);
  crew.announce('success');
  assert.equal(spy.lines.length, 3);
});

test('no cloud voice or unrelated speech engine interruption; fallback survives API errors', t => {
  const voices = [{name: 'Cloud', lang: 'en-US', localService: false}];
  const spy = speechMock(t, voices);
  const crew = createCrew();
  crew.setVoice(true);
  assert.ok(crew.announce('ready'));
  assert.equal(spy.lines.length, 0);
  voices.push({name: 'Offline', lang: 'en-US', localService: true});
  spy.speaking = true;
  assert.ok(crew.announce('failure'));
  assert.equal(spy.cancels, 0);
  spy.speaking = false;
  spy.speak = () => { throw new Error('permission denied'); };
  assert.ok(crew.announce('dock'));
  assert.ok(crew.announce('heat'));
  assert.equal(spy.cancels, 0);
});
