import { type ActionError, isActionError } from "astro:actions";
import type { CellarState } from "./types";

const POLL = 10_000;
const IDLE = 600_000;

type Status = "live" | "paused" | "reconnecting";

interface Listeners {
  onState: (state: CellarState) => void;
  onStatus: (status: Status) => void;
}

type Answer = { data?: CellarState; error?: ActionError };

/**
 * Keep the bottles and ratings in step with the server.
 *
 * All requests wait for each other, so that an old answer never replaces a
 * newer one.
 *
 * @param read the action that reads the state
 * @param listeners what to call when something changes
 * @returns a function that sends a change
 */
export function connect(
  read: () => Promise<Answer>,
  { onState, onStatus }: Listeners,
) {
  let queue: Promise<unknown> = Promise.resolve();
  let timer = 0;
  let isPaused = false;
  let lastActive = Date.now();

  function send(action: () => Promise<Answer>) {
    const request = queue.then(async () => {
      // An action rejects when the network fails.
      const { data, error } = await action().catch(() => ({
        data: undefined,
        error: undefined,
      }));
      if (isActionError(error) && error.code === "UNAUTHORIZED") {
        // The server shows why.
        location.reload();
      }
      if (data) {
        onState(data);
      }
      return { isDone: data !== undefined, code: error?.code };
    });
    queue = request;
    return request;
  }

  async function poll() {
    clearTimeout(timer);
    const { isDone } = await send(read);
    if (isPaused) {
      return;
    }
    onStatus(isDone ? "live" : "reconnecting");
    clearTimeout(timer);
    timer = window.setTimeout(next, POLL);
  }

  function next() {
    // A forgotten tab would keep the database awake, which costs credits.
    if (Date.now() - lastActive > IDLE) {
      pause();
    } else {
      void poll();
    }
  }

  function pause() {
    isPaused = true;
    clearTimeout(timer);
    onStatus("paused");
  }

  function resume() {
    lastActive = Date.now();
    if (isPaused && !document.hidden) {
      isPaused = false;
      void poll();
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
    } else {
      resume();
    }
  });
  addEventListener("pagehide", pause);
  addEventListener("pageshow", resume);
  addEventListener("online", () => {
    if (!isPaused) {
      void poll();
    }
  });
  for (const type of ["pointerdown", "pointermove", "keydown", "scroll"]) {
    addEventListener(type, resume, { capture: true, passive: true });
  }

  timer = window.setTimeout(next, POLL);
  return send;
}
