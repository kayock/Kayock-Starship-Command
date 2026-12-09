/**
 * Offline crew subtitles and optional device-local speech.
 *
 * Events: ready, beacon, tide, heat, engines, shields, dock, rescued, escape,
 * success, failure. announce() returns the new history entry, or null for an
 * unknown/cooling-down key. onLine receives {key,speaker,text,priority,at}.
 * Priority is a number from 0 to 3; only urgent speech (>=2) can interrupt a
 * lower-priority line. Busy low-priority lines still appear as subtitles.
 * Voice is off by default. Mute affects speech only, and reset keeps settings.
 */
const events = Object.freeze({
  ready: ['Helm', 'Manual flight ready. Keep the rescue beacon in sight.', 0, 9000],
  beacon: ['Science', 'Probe beacon deployed; I am tracking its signal.', 1, 9000],
  tide: ['Science', 'Tidal stress is climbing. Give the black hole a wider berth.', 2, 6500],
  heat: ['Engineering', 'The hull is heating up. Break away from the bright band.', 2, 6500],
  engines: ['Engineering', 'Auxiliary power is routed to engines. We have more thrust, but less shield protection.', 2, 7000],
  shields: ['Computer', 'Shields have priority. Thrust is reduced.', 2, 7000],
  dock: ['Helm', 'Docking unavailable. Check your range and match the research ship’s speed.', 2, 8500],
  rescued: ['Engineering', 'Survivors are aboard. We can leave now.', 3, 9500],
  escape: ['Helm', 'The way out is marked. Take us clear of the gravity well.', 2, 8500],
  success: ['Computer', 'Ship clear. Rescue confirmed.', 3, 12000],
  failure: ['Computer', 'Flight ended. Review the log before the next attempt.', 3, 12000],
  training_ready: ['Helm', 'Three Suns sector. Bring us up to speed, then brake near Relay Three.', 1, 10000],
  training_brake: ['Helm', 'Good thrust. Use the brakes inside the station’s approach zone.', 1, 14000],
  training_buoy: ['Science', 'Training buoy deployed. Signal is clear under all three suns.', 1, 8000],
  training_success: ['Computer', 'Docking certified. Welcome to Relay Three.', 3, 12000],
  training_failure: ['Computer', 'Training run stopped. Review your approach and try again.', 3, 12000],
  mission_buoy: ['Science', 'Tracking buoy online.', 1, 7000],
  dying_ready: ['Helm', 'The outpost is straight ahead. Dock before the shock front reaches it.', 1, 12000],
  dying_board: ['Engineering', 'First group aboard. We can launch now, or hold for the people still crossing.', 2, 10000],
  dying_front: ['Science', 'The front is almost on top of the outpost. We need to move.', 2, 9000],
  dying_success: ['Computer', 'Ship clear of the shock front. Evacuation tally is available.', 3, 10000],
  dying_failure: ['Computer', 'Evacuation attempt ended. Review the casualty tally and retry.', 3, 10000],
  silent_ready: ['Engineering', 'Main drive is at thirty-four percent. Quiet thrust only until we reach the relay.', 2, 10000],
  silent_repair: ['Engineering', 'Drive isolated. Hold position. I need three seconds to reconnect the bypass.', 2, 10000],
  silent_escape: ['Helm', 'Impulse is back. Take us through the extraction marker. Keep it quiet if you can.', 2, 10000],
  silent_success: ['Helm', 'We cleared the belt. Set course for home before that patrol comes around again.', 3, 10000],
  silent_failure: ['Engineering', 'We lost the ship. Reset the flight and watch the emergency reserve and patrol lock.', 3, 10000],
  titans_ready: ['Science', 'Two horizons ahead. Deploy the timing relay, then give this pair plenty of room.', 2, 10000],
  titans_merged: ['Science', 'One remnant. The receiver is picking up ringdown. Keep her pointed at the signal.', 2, 10000],
  titans_success: ['Science', 'We have the entire ringdown. That is one recording I want to take home.', 3, 10000],
  titans_failure: ['Helm', 'Rehearsal ended. We can reset and try for a stable capture.', 3, 10000],
  engineering_ready: ['Engineering', 'Main power is offline. There is an arcing conduit on the backup bus.', 2, 10000],
  engineering_isolated: ['Engineering', 'Fault isolated. Auxiliary power can carry the repair team.', 2, 10000],
  engineering_main: ['Engineering', 'Main reactor stable. Restoring propulsion and communications is next.', 2, 10000],
  engineering_success: ['Computer', 'Departure clearance received. Ship recovery complete.', 3, 10000],
  engineering_failure: ['Helm', 'Recovery failed. The drill can be restarted from flight operations.', 3, 10000],
  tactics_ready: ['Helm', 'Practice range is clear. Pick a drone and let the lock settle.', 2, 10000],
  tactics_success: ['Computer', 'Exercise complete. All training drones accounted for.', 3, 10000],
  tactics_failure: ['Computer', 'Exercise ended. Returning control to flight operations.', 3, 10000],
  explore_ready: ['Science', 'Choose a destination. We have time to look around.', 2, 10000],
  explore_failure: ['Helm', 'Telemetry lost. We can launch another survey from the sector entrance.', 3, 10000],
  survey_ready: ['Science', 'We have three targets and a signal nobody filed. Take them in whatever order you like.', 2, 10000],
  survey_success: ['Science', 'The gate has our data. We left this sector better mapped than we found it.', 3, 10000],
  survey_failure: ['Helm', 'The survey gate has lost our signal. Reset the flight and stay inside the charted region.', 3, 10000],
  defense_ready: ['Helm', 'Raider contacts ahead. Keep them away from Kestrel Station.', 1, 10000],
  defense_wave: ['Science', 'Second wave on sensors. This is the last group.', 2, 10000],
  defense_damage: ['Engineering', 'Engines damaged. We can pull back to Kestrel for field repairs.', 2, 12000],
  defense_success: ['Computer', 'Both waves repelled. Kestrel Station is secure.', 3, 10000],
  defense_failure: ['Computer', 'Station defense failed. Review the damage report and try again.', 3, 10000],
  nebula_ready: ['Science', 'The signal is weak. Follow the bearing and pulse when you are closer.', 1, 10000],
  nebula_lock: ['Science', 'That is the Ardent. I have a lock.', 2, 8000],
  nebula_return: ['Helm', 'Survivors aboard. Let us get back to the entry buoy.', 2, 8500],
  nebula_success: ['Computer', 'Entry buoy reached. Rescue logged.', 3, 10000],
  nebula_failure: ['Computer', 'Contact lost. Review the flight and try again.', 3, 10000],
  tidal_ready: ['Science', 'A star is about to skim the black hole. Take a reference image first, then pull back to the lookout.', 2, 10000],
  tidal_stream: ['Science', 'The star is coming apart. Watch the violet stream bend back while the blue debris heads out.', 2, 10000000],
  tidal_success: ['Computer', 'Reference and disruption data recorded.', 3, 10000],
  tidal_failure: ['Computer', 'Disruption survey failed. Keep to the marked lookout.', 3, 10000],
  pulsar_ready: ['Science', 'There is our lighthouse. Keep outside the inner zone and line up on the first timing baseline.', 2, 10000],
  pulsar_return: ['Helm', 'Two timing runs in the log. Bring the data to the relay.', 2, 10000000],
  pulsar_success: ['Computer', 'Pulsar timing survey uploaded.', 3, 10000],
  pulsar_failure: ['Computer', 'Survey contact lost. Review exposure and stand off from the pulsar.', 3, 10000],
  crossing_ready: ['Helm', 'Civilian distress call beyond the demarcation. Captain, your orders.', 1, 12000],
  crossing_success: ['Computer', 'Command exercise ended. Your after-action report is ready.', 3, 10000],
  crossing_failure: ['Computer', 'Time expired. Your after-action report records the outcome.', 3, 10000],
});

const clamp = (n, max) => Math.max(0, Math.min(max, n));
const limit = 50;
const clock = () => globalThis.performance?.now?.() ?? Date.now();

export function createCrew({onLine, now = clock, clips = {}, audio} = {}) {
  let enabled = false;
  let muted = false;
  let volume = 0.8;
  let active = null;
  const latest = new Map();
  const history = [];

  function stop() {
    if (!active) return;
    const old = active;
    active = null; // Some engines dispatch canceled callbacks synchronously.
    try { if(old.audio) { old.audio.pause(); old.audio.onended=null; old.audio.onerror=null; } else old.engine.cancel(); } catch { /* Audio is optional. */ }
  }

  function speak(line) {
    if (!enabled || muted || volume === 0) return;
    try {
      if(audio && Object.hasOwn(clips,line.key)) {
        if(active) {
          if(line.priority<2 || line.priority<=active.priority)return;
          stop();
        }
        const queued={audio,priority:line.priority};active=queued;
        const clear=()=>{if(active===queued)active=null;};
        audio.src=clips[line.key];audio.volume=volume;
        audio.onended=clear;audio.onerror=clear;
        try { audio.play()?.catch(clear); } catch { clear(); }
        return;
      }
      const engine = globalThis.speechSynthesis;
      const Utterance = globalThis.SpeechSynthesisUtterance;
      if (!engine || typeof Utterance !== 'function') return;
      const known = engine.getVoices().filter(voice => voice.localService === true);
      const local = known.filter(voice => /^en(?:[-_]|$)/i.test(voice.lang ?? ''));
      if (!local.length) return;
      const pref = local.find(voice => voice.default) ?? local[0];
      if (active) {
        if (line.priority < 2 || line.priority <= active.priority) return;
        stop();
      } else if (engine.speaking || engine.pending) {
        return; // Don't interrupt audio a different component owns.
      }
      const utterance = new Utterance(line.text);
      utterance.voice = pref;
      utterance.lang = pref.lang || 'en-US';
      utterance.volume = volume;
      // Different delivery without requiring a particular voice catalog.
      utterance.rate = {Helm: 1.03, Science: 0.98, Engineering: 1.02, Computer: 0.93}[line.speaker] ?? 1;
      utterance.pitch = {Helm: 1, Science: 1.08, Engineering: 0.94, Computer: 0.87}[line.speaker] ?? 1;
      active = {utterance, engine, priority: line.priority};
      const clear = () => {
        if (active?.utterance === utterance) active = null;
      };
      utterance.onend = clear;
      utterance.onerror = clear;
      try { engine.speak(utterance); } catch { clear(); }
    } catch { /* An unavailable speech API must never block flight/subtitles. */ }
  }

  return {
    announce(key, {priority} = {}) {
      if (!Object.hasOwn(events, key)) return null;
      const [speaker, text, defaultPriority, cooldown] = events[key];
      const stamp = now();
      const previous = latest.get(key);
      if (previous !== undefined && stamp - previous < cooldown) return null;
      latest.set(key, stamp);
      const entry = Object.freeze({
        key, speaker, text, priority: Number.isFinite(priority) ? clamp(priority, 3) : defaultPriority,
        at: Math.round(stamp),
      });
      history.push(entry);
      if (history.length > limit) history.shift();
      onLine?.(entry);
      speak(entry);
      return entry;
    },
    setVoice(next) {
      enabled = !!next;
      if (!enabled) stop();
    },
    setVolume(level) {
      if (Number.isFinite(level)) volume = clamp(level, 1);
      if (volume === 0) stop();
      else if(active?.audio) active.audio.volume=volume;
    },
    setMuted(next) {
      muted = !!next;
      if (muted) stop();
    },
    reset() {
      stop();
      latest.clear();
      history.length = 0;
    },
    history,
  };
}
