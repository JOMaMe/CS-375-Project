const MUSIC_LIBRARY = {
  title: { tracks: ["Title"], mode: "loop" },
  overworld: {
    tracks: ["Overworld1", "Overworld2", "Overworld3", "Overworld4", "Overworld5"],
    mode: "shuffle"
  },
  battle: { tracks: ["Battle1", "Battle2", "Battle3", "Battle4"], mode: "loop" },
  boss: { tracks: ["Boss1", "Boss2", "Boss3"], mode: "loop" },
  clear: { tracks: ["Clear"], mode: "once" },
  finalBoss: { tracks: ["Final Boss"], mode: "loop" },
  imposter1: { tracks: ["Imposter1"], mode: "loop" },
  imposter2: { tracks: ["Imposter2"], mode: "loop" },
  evil: { tracks: ["Evil1", "Evil2"], mode: "loop" },
  credits: { tracks: ["Credits"], mode: "once" },
  gameOver: { tracks: ["game-over"], mode: "once" }
};

function createMusicPlayer({ basePath = "assets/music/", volume = 0.5, fadeMs = 800 } = {}) {
  let current = null;
  let blocked = null;
  const lastPlayed = new Map();

  function pickTrack(category) {
    const { tracks } = MUSIC_LIBRARY[category];
    const options = tracks.length > 1
      ? tracks.filter((track) => track !== lastPlayed.get(category))
      : tracks;
    const track = options[Math.floor(Math.random() * options.length)];
    lastPlayed.set(category, track);
    return track;
  }

  function fade(entry, target, ms, done) {
    clearInterval(entry.fadeTimer);
    const { audio } = entry;
    const from = audio.volume;
    const startedAt = performance.now();
    entry.fadeTimer = setInterval(() => {
      const t = ms > 0 ? Math.min(1, (performance.now() - startedAt) / ms) : 1;
      audio.volume = from + (target - from) * t;
      if (t >= 1) {
        clearInterval(entry.fadeTimer);
        done?.();
      }
    }, 30);
  }

  function release(entry, ms) {
    if (blocked === entry) blocked = null;
    fade(entry, 0, ms, () => {
      entry.audio.pause();
      entry.audio.removeAttribute("src");
      entry.audio.load();
    });
  }

  function attemptPlay(entry) {
    entry.audio.play()
      .then(() => fade(entry, volume, fadeMs))
      .catch((error) => {
        if (error.name === "NotAllowedError") {
          blocked = entry;
        } else {
          console.warn(`Could not play ${entry.audio.src}:`, error);
        }
      });
  }

  function start(category, fadeOutMs, onEnd) {
    const { mode } = MUSIC_LIBRARY[category];
    if (current) release(current, fadeOutMs);

    const audio = new Audio(`${basePath}${encodeURIComponent(pickTrack(category))}.mp3`);
    audio.loop = mode === "loop";
    audio.volume = 0;
    const entry = { audio, category, fadeTimer: null };
    current = entry;

    audio.addEventListener("ended", () => {
      if (current !== entry) return;
      if (mode === "shuffle") {
        start(category, 0, onEnd);
      } else {
        current = null;
        onEnd?.();
      }
    });
    audio.addEventListener("error", () => {
      if (audio.getAttribute("src")) console.warn(`Missing or unreadable track: ${audio.src}`);
    });

    attemptPlay(entry);
  }

  function play(category, { fadeOutMs = fadeMs, onEnd } = {}) {
    if (!MUSIC_LIBRARY[category]) {
      console.warn(`Unknown music category: ${category}`);
      return;
    }
    if (current?.category === category) return;
    start(category, fadeOutMs, onEnd);
  }

  function stop(fadeOutMs = fadeMs) {
    if (current) release(current, fadeOutMs);
    current = null;
  }

  const unlock = () => {
    if (blocked && blocked === current) attemptPlay(blocked);
    blocked = null;
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);

  return { play, stop };
}
