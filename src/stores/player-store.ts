import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Song } from "@/lib/types";
import { withoutBlocked } from "@/lib/content-filter";
import { getAudio, mediaSrc, proxiedSrc } from "@/lib/audio";
import { useProgress } from "@/stores/progress-store";
import { useLibrary } from "@/stores/library-store";

export type RepeatMode = "off" | "all" | "one";

interface PlayerState {
  queue: Song[];
  currentIndex: number;
  isPlaying: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  volume: number;
  muted: boolean;
  autoAddSimilar: boolean;
  queueOpen: boolean;
  lyricsOpen: boolean;
  usedProxyFor: string;
  /** Last known playhead position, used to resume after a reload. */
  position: number;
  positionId: string;
  /** Sleep timer: absolute timestamp for "in N minutes", null otherwise. */
  sleepAt: number | null;
  sleepMode: "time" | "track" | null;
  /** Played song ids, oldest → newest, for a true "previous" button. */
  history: string[];
  /** Songs stepped back from, so Next retraces the exact path. */
  forward: string[];
  /** Remaining song ids in the current shuffle cycle (no repeats until exhausted). */
  shuffleBag: string[];
  setSleep: (minutes: number | "track" | null) => void;

  playQueue: (songs: Song[], startIndex?: number) => void;
  playNow: (song: Song, context?: Song[]) => void;
  setPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  handleEnded: () => void;
  seekTo: (time: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  toggleAutoAdd: () => void;
  setQueueOpen: (open: boolean) => void;
  setLyricsOpen: (open: boolean) => void;
  addNext: (song: Song) => void;
  addToQueue: (song: Song) => void;
  removeAt: (index: number) => void;
  move: (from: number, to: number) => void;
  clearQueue: () => void;
  setIndex: (index: number) => void;
}

function loadCurrent(autoplay = true) {
  const audio = getAudio();
  const state = usePlayer.getState();
  const song = state.queue[state.currentIndex];
  if (!audio) return;
  const src = song ? mediaSrc(song) : "";
  if (!src) {
    // Nothing playable — stop instead of leaving the previous track running.
    audio.pause();
    audio.removeAttribute("src");
    usePlayer.setState({ isPlaying: false });
    useProgress.getState().resetProgress();
    return;
  }
  if (song && state.positionId !== song.id) {
    // New track: forget the previous playhead so we start from zero.
    usePlayer.setState({ position: 0, positionId: song.id });
  }
  audio.src =
    !src.startsWith("/") && usePlayer.getState().usedProxyFor === song.id
      ? proxiedSrc(src)
      : src;
  audio.preload = autoplay ? "auto" : "metadata";
  audio.volume = usePlayer.getState().muted ? 0 : usePlayer.getState().volume;
  if (autoplay && song) {
    const library = useLibrary.getState();
    library.pushRecent(song);
    library.bumpPlay(song.id);
  }
  if (!autoplay) {
    audio.pause();
    return;
  }
  const p = audio.play();
  if (p) p.catch(() => usePlayer.setState({ isPlaying: false }));
}

function suggestIndex(songs: Song[], currentId?: string): number {
  if (!currentId) return 0;
  const i = songs.findIndex((s) => s.id === currentId);
  return i >= 0 ? i : 0;
}

const MAX_HISTORY = 100;

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A fresh permutation of the queue, excluding the song that is playing now. */
function buildShuffleBag(queue: Song[], excludeId?: string): string[] {
  return shuffled(
    queue.map((s) => s.id).filter((id) => id && id !== excludeId)
  );
}

function keepValid(ids: string[], queue: Song[]): string[] {
  const valid = new Set(queue.map((s) => s.id));
  return ids.filter((id) => valid.has(id));
}

function pushId(ids: string[], id?: string): string[] {
  if (!id) return ids;
  return [...ids, id].slice(-MAX_HISTORY);
}

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: [],
      currentIndex: -1,
      isPlaying: false,
      repeat: "off",
      shuffle: false,
      volume: 0.8,
      muted: false,
      autoAddSimilar: false,
      queueOpen: false,
      lyricsOpen: false,
      usedProxyFor: "",
      position: 0,
      positionId: "",
      sleepAt: null,
      sleepMode: null,
      history: [],
      forward: [],
      shuffleBag: [],

      setSleep: (minutes) => {
        if (minutes === null) {
          set({ sleepAt: null, sleepMode: null });
          return;
        }
        if (minutes === "track") {
          set({ sleepAt: null, sleepMode: "track" });
          return;
        }
        set({
          sleepAt: Date.now() + minutes * 60_000,
          sleepMode: "time",
        });
      },

  playQueue: (songs, startIndex = 0) => {
    if (!songs.length) return;
    const start = Math.max(0, Math.min(startIndex, songs.length - 1));
    set({
      queue: songs,
      currentIndex: start,
      isPlaying: true,
      history: [],
      forward: [],
      shuffleBag: buildShuffleBag(songs, songs[start]?.id),
    });
    loadCurrent();
  },

  playNow: (song, context) => {
    const songs = context?.length ? context : [song];
    const index = suggestIndex(songs, song.id);
    set({
      queue: songs,
      currentIndex: index,
      isPlaying: true,
      history: [],
      forward: [],
      shuffleBag: buildShuffleBag(songs, song.id),
    });
    loadCurrent();
  },

  setPlaying: (playing) => {
    set({ isPlaying: playing });
    const audio = getAudio();
    if (!audio) return;
    if (playing) {
      audio.preload = "auto";
      audio.play().catch(() => set({ isPlaying: false }));
    } else audio.pause();
  },

  togglePlay: () => {
    const { isPlaying, queue, currentIndex } = get();
    if (currentIndex < 0 || !queue.length) return;
    get().setPlaying(!isPlaying);
  },

  next: () => {
    const {
      queue,
      currentIndex,
      shuffle,
      repeat,
      history,
      forward,
      shuffleBag,
    } = get();
    if (!queue.length || currentIndex < 0) return;
    const currentId = queue[currentIndex]?.id;

    // If the user stepped back, Next retraces the exact path they came from.
    if (forward.length) {
      const nextId = forward[forward.length - 1];
      const idx = queue.findIndex((s) => s.id === nextId);
      if (idx >= 0) {
        set({
          currentIndex: idx,
          isPlaying: true,
          history: pushId(history, currentId),
          forward: forward.slice(0, -1),
        });
        loadCurrent();
        return;
      }
    }

    if (shuffle && queue.length > 1) {
      // Draw from a shuffled bag so every song is played once before any
      // song repeats, then reshuffle for the next cycle.
      let bag = keepValid(
        shuffleBag.filter((id) => id !== currentId),
        queue
      );
      if (!bag.length) bag = buildShuffleBag(queue, currentId);
      const nextId = bag[0];
      const idx = queue.findIndex((s) => s.id === nextId);
      set({
        currentIndex: idx >= 0 ? idx : currentIndex,
        isPlaying: true,
        history: pushId(history, currentId),
        forward: [],
        shuffleBag: bag.slice(1),
      });
      if (idx >= 0) loadCurrent();
      return;
    }

    const n = currentIndex + 1;
    if (n >= queue.length) {
      if (repeat === "all") {
        set({
          currentIndex: 0,
          isPlaying: true,
          history: pushId(history, currentId),
          forward: [],
        });
        loadCurrent();
      } else if (repeat === "off") {
        get().handleEnded();
      } else {
        const audio = getAudio();
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        }
        set({ isPlaying: true });
      }
      return;
    }
    set({
      currentIndex: n,
      isPlaying: true,
      history: pushId(history, currentId),
      forward: [],
    });
    loadCurrent();
  },

  prev: () => {
    const { queue, currentIndex, history, forward, repeat } = get();
    if (!queue.length || currentIndex < 0) return;
    // With a real play history, Previous always returns to the last song —
    // even if the current song has been playing for a while. Only restart the
    // current track when there is nothing to go back to.
    const audio = getAudio();
    if (audio && audio.currentTime > 3 && !history.length) {
      audio.currentTime = 0;
      return;
    }
    const currentId = queue[currentIndex]?.id;

    // Played-song history is authoritative, so Prev returns to the exact song
    // you heard last even in shuffle mode.
    for (let i = history.length - 1; i >= 0; i--) {
      const id = history[i];
      const idx = queue.findIndex((s) => s.id === id);
      if (idx >= 0 && id !== currentId) {
        set({
          currentIndex: idx,
          isPlaying: true,
          history: history.slice(0, i),
          forward: pushId(forward, currentId),
        });
        loadCurrent();
        return;
      }
    }

    // No in-session history (e.g. right after a reload): step back in order.
    const n = currentIndex - 1;
    if (n < 0) {
      if (repeat === "all") {
        set({ currentIndex: queue.length - 1, isPlaying: true, forward: [] });
        loadCurrent();
      }
      return;
    }
    set({
      currentIndex: n,
      isPlaying: true,
      forward: pushId(forward, currentId),
    });
    loadCurrent();
  },

  handleEnded: () => {
    const { repeat, shuffle, currentIndex, queue, autoAddSimilar, sleepMode } = get();
    if (sleepMode === "track") {
      // Sleep timer set to "end of track": stop here instead of advancing.
      const audio = getAudio();
      if (audio) audio.pause();
      set({ isPlaying: false, sleepMode: null, sleepAt: null });
      useProgress.getState().setProgress(
        useProgress.getState().duration,
        useProgress.getState().duration,
        0
      );
      return;
    }
    if (repeat === "one") {
      const audio = getAudio();
      if (audio) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
      set({ isPlaying: true });
      return;
    }
    const last = !shuffle && currentIndex >= queue.length - 1;
    if (last) {
      if (repeat === "all") {
        set({ currentIndex: 0, isPlaying: true });
        loadCurrent();
      } else if (autoAddSimilar) {
        void (async () => {
          await ensureQueueBacklog();
          const st = usePlayer.getState();
          if (st.queue.length - st.currentIndex >= 2) {
            st.next();
          } else {
            const audio = getAudio();
            if (audio) audio.pause();
            usePlayer.setState({ isPlaying: false });
          }
        })();
      } else {
        const audio = getAudio();
        if (audio) audio.pause();
        set({ isPlaying: false, currentIndex: queue.length ? queue.length - 1 : -1 });
      }
    } else {
      get().next();
    }
  },

  seekTo: (time) => {
    const audio = getAudio();
    if (!audio || !isFinite(time)) return;
    const progress = useProgress.getState();
    const d =
      isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : progress.duration;
    const target = Math.max(0, Math.min(time, d > 0 ? d : time));
    try {
      audio.currentTime = target;
    } catch {
      // Metadata may not be loaded yet; the next timeupdate will catch up.
      return;
    }
    const buffered =
      audio.buffered.length > 0
        ? audio.buffered.end(audio.buffered.length - 1)
        : progress.buffered;
    // Reflect the new position immediately. `timeupdate` only fires ~4x a
    // second and `seeked` can arrive late, which used to leave the timer stuck
    // on the old position after seeking.
    progress.setProgress(target, d, buffered);
    const state = get();
    const song = state.queue[state.currentIndex];
    if (song) set({ position: target, positionId: song.id });
  },

  setVolume: (volume) => {
    const v = Math.min(1, Math.max(0, volume));
    // Moving the slider off zero must unmute, otherwise the slider appears to
    // do nothing while the player is muted.
    set({ volume: v, muted: v === 0 });
    const audio = getAudio();
    if (audio) audio.volume = v;
  },

  toggleMute: () => {
    const muted = !get().muted;
    set({ muted });
    const audio = getAudio();
    if (audio) audio.volume = muted ? 0 : get().volume;
  },

  cycleRepeat: () => {
    const order: RepeatMode[] = ["off", "all", "one"];
    const idx = order.indexOf(get().repeat);
    set({ repeat: order[(idx + 1) % order.length] });
  },

  toggleShuffle: () => {
    const { shuffle, queue, currentIndex } = get();
    const enabled = !shuffle;
    set({
      shuffle: enabled,
      shuffleBag: enabled
        ? buildShuffleBag(queue, queue[currentIndex]?.id)
        : [],
      forward: [],
    });
  },

  toggleAutoAdd: () => set({ autoAddSimilar: !get().autoAddSimilar }),

  setQueueOpen: (open) => set({ queueOpen: open }),
  setLyricsOpen: (open) => set({ lyricsOpen: open }),

  addNext: (song) => {
    const { queue, currentIndex, history, forward, shuffleBag } = get();
    if (!queue.length) {
      set({
        queue: [song],
        currentIndex: 0,
        isPlaying: true,
        history: [],
        forward: [],
        shuffleBag: [],
      });
      loadCurrent();
      return;
    }
    const dup = queue.findIndex((s) => s.id === song.id);
    if (dup >= 0 && dup !== currentIndex) {
      const copy = [...queue];
      copy.splice(dup, 1);
      const insert = currentIndex + 1;
      copy.splice(insert, 0, song);
      let ci = currentIndex;
      if (dup < currentIndex) ci = currentIndex - 1;
      set({
        queue: copy,
        currentIndex: ci,
        history: keepValid(history, copy),
        forward: keepValid(forward, copy),
        shuffleBag: keepValid(shuffleBag, copy),
      });
      return;
    }
    const copy = [...queue];
    copy.splice(currentIndex + 1, 0, song);
    set({
      queue: copy,
      history: keepValid(history, copy),
      forward: keepValid(forward, copy),
      shuffleBag: keepValid(shuffleBag, copy),
    });
  },

  addToQueue: (song) => {
    const { queue, history, forward, shuffleBag, shuffle } = get();
    if (!queue.length) {
      set({
        queue: [song],
        currentIndex: 0,
        isPlaying: true,
        history: [],
        forward: [],
        shuffleBag: [],
      });
      loadCurrent();
      return;
    }
    if (queue.some((s) => s.id === song.id)) return;
    const nextQueue = [...queue, song];
    set({
      queue: nextQueue,
      history: keepValid(history, nextQueue),
      forward: keepValid(forward, nextQueue),
      shuffleBag:
        shuffle && !shuffleBag.includes(song.id)
          ? [...shuffleBag, song.id]
          : shuffleBag,
    });
  },

  removeAt: (index) => {
    const { queue, currentIndex, history, forward, shuffleBag } = get();
    if (index < 0 || index >= queue.length) return;
    const copy = queue.filter((_, i) => i !== index);
    if (!copy.length) {
      const audio = getAudio();
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
      }
      useProgress.getState().resetProgress();
      set({
        queue: [],
        currentIndex: -1,
        isPlaying: false,
        usedProxyFor: "",
        history: [],
        forward: [],
        shuffleBag: [],
      });
      return;
    }
    let ci = currentIndex;
    if (index < currentIndex) ci = currentIndex - 1;
    else if (index === currentIndex) {
      ci = Math.min(currentIndex, copy.length - 1);
    }
    set({
      queue: copy,
      currentIndex: ci,
      history: keepValid(history, copy),
      forward: keepValid(forward, copy),
      shuffleBag: keepValid(shuffleBag, copy),
    });
    // Reload after the state update so the new current song is what loads.
    // When paused we still swap the source (without autoplaying) so pressing
    // play resumes the correct track rather than the removed one.
    if (index === currentIndex) loadCurrent(get().isPlaying);
  },

  move: (from, to) => {
    const { queue, currentIndex } = get();
    if (
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= queue.length ||
      to >= queue.length
    ) {
      return;
    }
    const copy = [...queue];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);

    let ci = currentIndex;
    if (from === currentIndex) ci = to;
    else if (from < currentIndex && to >= currentIndex) ci = currentIndex - 1;
    else if (from > currentIndex && to <= currentIndex) ci = currentIndex + 1;

    set({ queue: copy, currentIndex: ci });
  },

  clearQueue: () => {
    const audio = getAudio();
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
    }
    useProgress.getState().resetProgress();
    set({
      queue: [],
      currentIndex: -1,
      isPlaying: false,
      usedProxyFor: "",
      position: 0,
      positionId: "",
      sleepAt: null,
      sleepMode: null,
      history: [],
      forward: [],
      shuffleBag: [],
    });
  },

  setIndex: (index) => {
    const { queue, currentIndex, history, shuffleBag } = get();
    if (index < 0 || index >= queue.length) return;
    const currentId = queue[currentIndex]?.id;
    const chosenId = queue[index]?.id;
    set({
      currentIndex: index,
      isPlaying: true,
      history: pushId(history, currentId),
      forward: [],
      shuffleBag: shuffleBag.filter((id) => id !== chosenId),
    });
    loadCurrent();
  },
    }),
    {
      name: "aevon-player-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Keep the user's session across reloads, but never persist transient UI
      // state or a stale "playing" flag (nothing is playing right after load).
      partialize: (state) => ({
        queue: state.queue.slice(0, 120),
        currentIndex: Math.min(state.currentIndex, Math.min(state.queue.length, 120) - 1),
        repeat: state.repeat,
        shuffle: state.shuffle,
        volume: state.volume,
        muted: state.muted,
        autoAddSimilar: state.autoAddSimilar,
        position: state.position,
        positionId: state.positionId,
        history: state.history.slice(-MAX_HISTORY),
        forward: state.forward.slice(-MAX_HISTORY),
        shuffleBag: state.shuffleBag.slice(0, 120),
      }),
      // Drop blocked-language tracks that an older session may have stored and
      // keep the playhead pointing at a real song.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PlayerState>;
        const savedQueue = Array.isArray(saved.queue) ? saved.queue : [];
        const queue = withoutBlocked(savedQueue);
        const dropped = queue.length !== savedQueue.length;
        const savedIndex =
          typeof saved.currentIndex === "number" ? saved.currentIndex : 0;
        const playingId = savedQueue[savedIndex]?.id;
        let currentIndex = savedIndex;
        if (!queue.length) currentIndex = -1;
        else if (dropped) {
          const stillThere = playingId
            ? queue.findIndex((song) => song.id === playingId)
            : -1;
          currentIndex = stillThere >= 0 ? stillThere : 0;
        } else if (currentIndex < 0 || currentIndex >= queue.length) {
          currentIndex = 0;
        }
        const history = keepValid(
          Array.isArray(saved.history) ? saved.history : [],
          queue
        );
        const forward = keepValid(
          Array.isArray(saved.forward) ? saved.forward : [],
          queue
        );
        const shuffleBag = keepValid(
          Array.isArray(saved.shuffleBag) ? saved.shuffleBag : [],
          queue
        );
        return {
          ...current,
          ...saved,
          queue,
          currentIndex,
          history,
          forward,
          shuffleBag,
          ...(dropped && currentIndex !== savedIndex
            ? { position: 0, positionId: "" }
            : null),
        };
      },
    }
  )
);

/**
 * Rebuilds the player after a reload: restores the queue and playhead but
 * stays paused so the browser never starts audio without a gesture.
 */
export function restoreSession() {
  const st = usePlayer.getState();
  if (!st.queue.length) return;
  if (st.currentIndex < 0 || st.currentIndex >= st.queue.length) return;
  loadCurrent(false);
}

/**
 * Appends similar-song suggestions to the end of the queue (never skips the
 * currently playing track). Used by the "auto-add similar songs" toggle.
 */
export async function ensureQueueBacklog() {
  const st = usePlayer.getState();
  if (!st.autoAddSimilar) return;
  const song = st.queue[st.currentIndex];
  if (!song) return;
  if (st.queue.length - st.currentIndex > 1) return;
  try {
    const res = await fetch(`/api/suggestions?id=${encodeURIComponent(song.id)}`);
    if (!res.ok) throw new Error("suggestions failed");
    const json = (await res.json()) as { songs?: Song[] };
    const fresh = (json.songs ?? []).filter(
      (s) => s.id && s.mediaUrl && !usePlayer.getState().queue.some((q) => q.id === s.id)
    );
    if (fresh.length) {
      const state = usePlayer.getState();
      usePlayer.setState({
        queue: [...state.queue, ...fresh],
        shuffleBag: state.shuffle
          ? [...state.shuffleBag, ...fresh.map((s) => s.id)]
          : state.shuffleBag,
      });
    }
  } catch {
    /* silently ignore — player just stops at queue end */
  }
}

/** Try to fall back to the proxy when the direct CDN link fails. */
export function markProxyUsed(songId: string) {
  usePlayer.setState({ usedProxyFor: songId });
}
