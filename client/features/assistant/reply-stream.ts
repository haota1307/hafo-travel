import type { ChatProgress } from "./assistant.schema";

type Preview = {
  text: string;
  stage?: Extract<ChatProgress, { stage: string }>["stage"];
};

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const catchUpMs = 90;
const charactersPerSecond = 150;
const finishMs = 120;

export function createReplyStream() {
  const listeners = new Set<() => void>();
  let preview: Preview = { text: "" };
  let pending = "";
  let frame: number | undefined;
  let lastPaint = 0;
  let remainingMs = 0;
  let complete: (() => void) | undefined;

  function publish(next: Preview) {
    preview = next;

    for (const listener of listeners) {
      listener();
    }
  }

  function paint(now: number) {
    const elapsed = lastPaint
      ? Math.min(now - lastPaint, catchUpMs)
      : 1000 / 60;
    const pacingMs = complete ? remainingMs : catchUpMs;
    const count = Math.ceil(
      elapsed * Math.max(charactersPerSecond / 1000, pending.length / pacingMs),
    );
    let end = pending.length;

    if (count < pending.length) {
      let remaining = count;

      for (const { index } of graphemes.segment(pending)) {
        if (remaining-- === 0) {
          end = index;
          break;
        }
      }
    }

    const text = preview.text + pending.slice(0, end);
    pending = pending.slice(end);

    if (pending) {
      lastPaint = now;
      remainingMs = Math.max(0, remainingMs - elapsed);
      frame = window.requestAnimationFrame(paint);
    } else {
      stop();
    }

    publish({ text });
  }

  function stop() {
    if (frame !== undefined) {
      window.cancelAnimationFrame(frame);
    }

    frame = undefined;
    pending = "";
    lastPaint = 0;
    complete?.();
    complete = undefined;
  }

  return {
    snapshot: () => preview,
    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    reset() {
      stop();
      publish({ text: "" });
    },
    push(event: ChatProgress) {
      if ("stage" in event) {
        stop();
        publish({ stage: event.stage, text: "" });

        return;
      }

      pending += event.delta;

      if (frame === undefined && pending) {
        frame = window.requestAnimationFrame(paint);
      }
    },
    finish(text: string) {
      if (
        !pending ||
        pending.length < 4 ||
        (preview.text + pending).trim() !== text.trim() ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        stop();

        return;
      }

      remainingMs = finishMs;

      return new Promise<void>((resolve) => {
        const timeout = setTimeout(stop, finishMs);
        complete = () => {
          clearTimeout(timeout);
          resolve();
        };
      });
    },
    stop,
  };
}
