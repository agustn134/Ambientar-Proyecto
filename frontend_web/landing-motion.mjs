// Video decorativo y progreso de scroll: sin datos de sesión ni servicios externos.
export function heroProgress(top, height, viewportHeight) {
  return Math.max(0, Math.min(1, -top / Math.max(1, height - viewportHeight)));
}

export function mountLandingMotion(root, win) {
  const hero = root.querySelector?.('[data-motion-hero]');
  const video = hero?.querySelector('video');
  const button = hero?.querySelector('[data-video-toggle]');
  if (!hero || !video || !button || !win?.matchMedia) return () => {};
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = win.matchMedia('(max-width: 767px)');
  const doc = root.ownerDocument;
  let disposed = false, manualPause = false, failed = false, frame = null, observer;
  let visible = true;
  const updateButton = () => {
    button.textContent = !video.paused ? 'Pausar video' : 'Reproducir video';
    button.setAttribute('aria-pressed', String(!video.paused));
  };
  const syncPlayback = () => {
    if (disposed) return;
    button.hidden = failed;
    if (manualPause || !visible || doc?.hidden || failed) {
      video.pause(); updateButton(); return;
    }
    if (!video.getAttribute('src')) {
      video.muted = true;
      video.src = video.dataset.src;
      video.load();
    }
    // El rechazo de autoplay conserva el póster y permite iniciar manualmente.
    Promise.resolve(video.play()).then(() => { if (!disposed) updateButton(); }).catch(() => { if (!disposed) updateButton(); });
  };
  const updateProgress = () => {
    frame = null;
    if (disposed) return;
    const rect = hero.getBoundingClientRect();
    const progress = reduce.matches || compact.matches ? 0 : heroProgress(rect.top, rect.height, win.innerHeight);
    hero.style.setProperty('--hero-progress', String(progress));
  };
  const schedule = () => { if (frame === null) frame = win.requestAnimationFrame(updateProgress); };
  const preferences = () => { schedule(); syncPlayback(); };
  const toggle = () => { manualPause = !video.paused; syncPlayback(); };
  const onError = () => { failed = true; hero.dataset.video = 'unavailable'; syncPlayback(); };
  const onPlaying = () => { hero.dataset.video = 'ready'; updateButton(); };
  button.addEventListener('click', toggle);
  video.addEventListener('error', onError);
  video.addEventListener('playing', onPlaying);
  video.addEventListener('pause', updateButton);
  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule, { passive: true });
  doc?.addEventListener('visibilitychange', syncPlayback);
  reduce.addEventListener('change', preferences);
  compact.addEventListener('change', preferences);
  if (win.IntersectionObserver) {
    observer = new win.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncPlayback(); });
    observer.observe(hero);
  }
  updateProgress(); syncPlayback();
  return () => {
    disposed = true;
    if (frame !== null) win.cancelAnimationFrame(frame);
    observer?.disconnect(); video.pause();
    button.removeEventListener('click', toggle);
    video.removeEventListener('error', onError);
    video.removeEventListener('playing', onPlaying);
    video.removeEventListener('pause', updateButton);
    win.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', schedule);
    doc?.removeEventListener('visibilitychange', syncPlayback);
    reduce.removeEventListener('change', preferences);
    compact.removeEventListener('change', preferences);
    video.removeAttribute('src'); video.load();
  };
}
