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
  const resumeKey = "music-resume";
  const resumeWindowMs = 15000;
  const resumeFadeMs = 150;
  let current = null;
  let blocked = null;
  let lastFile = null;
  const lastPlayed = new Map();

  function takeResumePoint(category) {
    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(resumeKey));
    } catch {
      saved = null;
    }
    sessionStorage.removeItem(resumeKey);
    if (
      !saved ||
      saved.category !== category ||
      !MUSIC_LIBRARY[category].tracks.includes(saved.track) ||
      Date.now() - saved.savedAt > resumeWindowMs
    ) {
      return null;
    }
    return saved;
  }

  function saveResumePoint() {
    if (!current) return;
    sessionStorage.setItem(resumeKey, JSON.stringify({
      category: current.category,
      track: current.track,
      time: current.audio.currentTime,
      savedAt: Date.now()
    }));
  }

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
      .then(() => fade(entry, volume, entry.fadeInMs))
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

    const resume = takeResumePoint(category);
    const track = resume ? resume.track : pickTrack(category);
    lastPlayed.set(category, track);

    const audio = new Audio(`${basePath}${encodeURIComponent(track)}.mp3`);
    audio.loop = mode === "loop";
    audio.volume = 0;
    const entry = { audio, category, track, fadeTimer: null, fadeInMs: resume ? resumeFadeMs : fadeMs };
    current = entry;

    if (resume) {
      audio.addEventListener("loadedmetadata", () => {
        const { duration } = audio;
        audio.currentTime = Number.isFinite(duration) && duration > 0
          ? resume.time % duration
          : resume.time;
      }, { once: true });
    }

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

  function playFile(src, { mode = "loop", fadeOutMs = fadeMs, onEnd } = {}) {
    if (typeof src !== "string" || !src) {
      console.warn("Cannot play music without a file reference.");
      return;
    }
    if (current?.file === src || (!current && lastFile === src)) return;
    if (current) release(current, fadeOutMs);

    const audio = new Audio(src);
    audio.loop = mode === "loop";
    audio.volume = 0;
    const entry = { audio, file: src, fadeTimer: null, fadeInMs: fadeMs };
    current = entry;
    lastFile = src;

    audio.addEventListener("ended", () => {
      if (current !== entry) return;
      current = null;
      onEnd?.();
    });
    audio.addEventListener("error", () => {
      if (audio.getAttribute("src")) console.warn(`Missing or unreadable track: ${audio.src}`);
    });
    attemptPlay(entry);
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
  window.addEventListener("pagehide", saveResumePoint);

  return { play, playFile, stop };
}
