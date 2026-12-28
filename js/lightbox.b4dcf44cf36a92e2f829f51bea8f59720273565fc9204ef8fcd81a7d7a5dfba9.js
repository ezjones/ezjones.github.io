// Pictures in a post open on top of the page. Without this script the links just open the picture.
// Arrows or the buttons go to the next one, a click on a picture that is larger than the screen zooms in,
// and Esc, the X or a click outside closes it.
(function () {
  var links = [].slice.call(document.querySelectorAll('.post-content p img, .post-content div a > img')).map(function (img) {
    var a = img.closest('a');
    if (!a) { a = document.createElement('a'); a.href = img.getAttribute('src'); img.replaceWith(a); a.append(img); }
    return a;
  }).filter(function (a) { return /\.(jpe?g|png|gif|webp|avif|svg)$/i.test(a.pathname); });
  if (!links.length || !window.HTMLDialogElement) return;

  var box = document.createElement('dialog'), at = 0;
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Picture viewer');
  box.tabIndex = -1;
  box.innerHTML = '<div class="lightbox-view"><img alt=""></div>' +
    '<button type="button" class="lightbox-prev" aria-label="Previous picture">‹</button>' +
    '<button type="button" class="lightbox-next" aria-label="Next picture">›</button>' +
    '<button type="button" class="lightbox-close" aria-label="Close">×</button>';
  document.body.append(box);
  var view = box.firstChild, pic = view.firstChild;

  function fits() { return pic.naturalWidth <= pic.clientWidth + 1; }
  function size() {  // small pictures grow to at most twice their size
    pic.style.width = view.classList.contains('full') ? '' :
      Math.min(pic.naturalWidth * 2, view.clientWidth, view.clientHeight * pic.naturalWidth / pic.naturalHeight) + 'px';
    pic.style.cursor = view.classList.contains('full') ? 'zoom-out' : fits() ? 'default' : 'zoom-in';
  }
  function show(i) {
    at = (i + links.length) % links.length;
    view.classList.remove('full');
    pic.style.width = '0';
    pic.alt = links[at].querySelector('img').alt;
    pic.src = links[at].href;
    if (pic.complete && pic.naturalWidth) size();
  }
  pic.addEventListener('load', size);
  window.addEventListener('resize', function () { if (box.open) size(); });

  links.forEach(function (a, i) {
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); box.showModal(); box.focus(); show(i);  // focus the viewer, so no button is outlined
    });
  });
  pic.addEventListener('click', function (e) {
    if (!view.classList.contains('full') && fits()) return;
    var r = pic.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    view.classList.toggle('full'); size();
    view.scrollTo(x * pic.clientWidth - view.clientWidth / 2, y * pic.clientHeight - view.clientHeight / 2);
  });
  view.addEventListener('click', function (e) { if (e.target === view) box.close(); });
  box.querySelector('.lightbox-prev').addEventListener('click', function () { show(at - 1); });
  box.querySelector('.lightbox-next').addEventListener('click', function () { show(at + 1); });
  box.querySelector('.lightbox-close').addEventListener('click', function () { box.close(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
  });
  box.addEventListener('close', function () { pic.removeAttribute('src'); });
  if (links.length < 2) box.classList.add('single');
})();
