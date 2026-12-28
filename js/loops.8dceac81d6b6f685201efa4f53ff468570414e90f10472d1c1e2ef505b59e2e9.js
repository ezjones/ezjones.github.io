// Plays the silent loops on the hero and the cards. The still stays visible until a loop is really playing.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover)').matches;
  const play = v => { v.wanted = true; v.play().catch(() => {}); };
  const stop = v => { v.wanted = false; v.classList.remove('on'); v.pause(); };
  const whenSeen = (v, amount) => new IntersectionObserver(
    es => es.forEach(e => e.isIntersecting && !v.held ? play(v) : stop(v)), { threshold: amount }).observe(v);

  document.querySelectorAll('video[data-loop]').forEach(v => {
    v.addEventListener('playing', () => { if (v.wanted) v.classList.add('on'); });
    if (v.dataset.loop === 'auto') return hero(v);
    if (still) return;
    if (!canHover || v.dataset.loop === 'seen') return whenSeen(v, .4);
    const card = v.closest('a');
    card.addEventListener('pointerenter', () => play(v));
    card.addEventListener('pointerleave', () => stop(v));
    card.addEventListener('focus', () => play(v));
    card.addEventListener('blur', () => stop(v));
  });

  function hero(v) {
    const b = v.closest('.hero').querySelector('.hero-pause');
    const label = () => { b.textContent = v.held ? 'Play' : 'Pause'; };
    v.held = still; label(); b.hidden = false;
    b.addEventListener('click', () => { v.held = !v.held; v.held ? v.pause() : play(v); label(); });
    whenSeen(v, .2);
  }

  // Loops inside posts start by themselves. With reduced motion they wait for a click.
  if (still) document.querySelectorAll('.post-content video[autoplay]').forEach(v => { v.autoplay = false; v.pause(); v.controls = true; });
})();
