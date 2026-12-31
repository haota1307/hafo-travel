export function followChat(log: HTMLElement) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const bottom = () => Math.max(0, log.scrollHeight - log.clientHeight);
  let following = true;
  let frame: number | undefined;
  let lastTime = 0;
  log.scrollTop = bottom();
  let lastTop = log.scrollTop;

  function stop() {
    if (frame !== undefined) {
      window.cancelAnimationFrame(frame);
    }

    frame = undefined;
    lastTime = 0;
  }

  function advance(now: number) {
    const target = bottom();
    const distance = target - log.scrollTop;

    if (distance <= 2 || reducedMotion.matches) {
      log.scrollTop = target;
      lastTop = log.scrollTop;
      stop();

      return;
    }

    const elapsed = lastTime ? now - lastTime : 1000 / 60;
    const step = Math.ceil(distance * (1 - Math.exp(-elapsed / 45)));
    log.scrollTop += step;
    lastTop = log.scrollTop;
    lastTime = now;
    frame = window.requestAnimationFrame(advance);
  }

  function onScroll() {
    if (bottom() - log.scrollTop <= 2) {
      following = true;
    } else if (log.scrollTop < lastTop) {
      following = false;
      stop();
    }

    lastTop = log.scrollTop;
  }

  const observer = new window.ResizeObserver(() => {
    if (following && frame === undefined && bottom() > log.scrollTop + 1) {
      frame = window.requestAnimationFrame(advance);
    }
  });
  observer.observe(log);

  if (log.firstElementChild) {
    observer.observe(log.firstElementChild);
  }

  log.addEventListener("scroll", onScroll, { passive: true });

  return () => {
    stop();
    observer.disconnect();
    log.removeEventListener("scroll", onScroll);
  };
}
