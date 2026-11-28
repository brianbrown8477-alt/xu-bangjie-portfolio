const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const videos = [];
const beat = { control: 240, reveal: 620, opener: 880, stagger: 105, ease: 'cubicBezier(.22, 1, .36, 1)' };
const runningMotion = new Set();

function runMotion(build) {
  const anime = window.anime;
  if (!anime || reducedMotion.matches || document.hidden) return;
  const sequence = anime.createTimeline({
    autoplay: false,
    defaults: { ease: beat.ease },
    onComplete: () => settleMotion(sequence),
  });
  build(sequence, anime);
  runningMotion.add(sequence);
  sequence.play();
  return sequence;
}

function settleMotion(sequence) {
  if (runningMotion.delete(sequence)) sequence.revert();
}

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) runningMotion.forEach(settleMotion);
});

const symbols = {
  play: '<path d="m8 5 12 7-12 7V5Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5v14M15 5v14" stroke-width="2.6"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  fullscreen: '<path d="M9 5H5v4m10-4h4v4M9 19H5v-4m10 4h4v-4"/>',
  exitFullscreen: '<path d="M5 9h4V5m10 4h-4V5M5 15h4v4m10-4h-4v4"/>',
};

function icon(button, symbol) {
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[symbol]}</svg>`;
}

function makeButton(className, label, text = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = text;
  return button;
}

function timecode(seconds) {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function preferSmallMedia() {
  const connection = navigator.connection;
  return new URLSearchParams(location.search).get('mobile') === '1'
    || navigator.userAgentData?.mobile === true
    || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent)
    || matchMedia('(max-width: 720px)').matches
    || connection?.saveData
    || /(^|-)2g$/.test(connection?.effectiveType || '');
}

function localAsset(path) {
  return preferSmallMedia() ? path.replace(/^media\//, 'media/mobile/') : path;
}

function videoSources(path) {
  const local = localAsset(path);
  if (local !== path && location.hostname.endsWith('.github.io')) {
    return [`https://cdn.jsdmirror.com/gh/brianbrown8477-alt/xu-bangjie-portfolio@0a98176/site/${local}?v=half1`, local, path];
  }
  return local === path ? [path] : [local, path];
}

function normalImage(img, path, fullSize = false) {
  img.src = fullSize ? path : localAsset(path);
  img.onerror = () => {
    img.onerror = null;
    if (!img.getAttribute('src') || img.getAttribute('src') === path) return;
    img.src = path;
  };
}

function createPlayer(frame, item, featured = false) {
  const video = document.createElement('video');
  const desktopCover = `${item.src}?v=1080`;
  const getSources = () => {
    if (!featured) return videoSources(item.src);
    const cover = localAsset(item.src);
    return cover === item.src ? [desktopCover] : [cover, desktopCover];
  };
  const poster = localAsset(item.poster);
  video.poster = featured && poster === item.poster ? `${poster}?v=1080` : poster;
  video.setAttribute('aria-label', item.title);
  video.defaultMuted = video.muted = true;
  video.playsInline = true;
  video.preload = 'none';
  video.loop = true;
  if (featured) video.id = 'hero-video';

  const play = makeButton('media-button play-control', '播放');
  const mute = item.audio ? makeButton('media-button mute-control', '声音') : null;
  const fullscreen = makeButton('media-button fullscreen-control', '全屏');
  const controls = document.createElement('div');
  controls.className = 'media-controls';
  if (mute) controls.append(mute);
  controls.append(fullscreen);
  const status = document.createElement('span');
  status.className = 'video-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  frame.append(video, play, controls, status);

  let sources = getSources();
  let sourceIndex = 0;
  let requested = false;
  let generation = 0;
  let loadingTimeout;

  function setStatus(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  function updateControls() {
    const playing = !video.paused;
    const playLabel = playing ? '暂停' : '播放';
    frame.classList.toggle('is-playing', playing);
    icon(play, playing ? 'pause' : 'play');
    play.setAttribute('aria-label', playLabel);
    play.title = playLabel;
    if (mute) {
      mute.setAttribute('aria-pressed', String(!video.muted));
      mute.title = video.muted ? '开启声音' : '关闭声音';
      icon(mute, video.muted ? 'mute' : 'sound');
    }
  }

  function loadSource() {
    video.src = sources[sourceIndex];
    video.preload = 'metadata';
  }

  function pause() {
    requested = false;
    generation++;
    video.pause();
    clearTimeout(loadingTimeout);
    setStatus('');
  }

  async function playSource(silent) {
    const attempt = ++generation;
    try {
      await video.play();
    } catch (error) {
      if (generation !== attempt || video.error || error.name === 'AbortError') return;
      pause();
      if (!silent) setStatus('点击播放重试');
    }
  }

  let silentStart = false;
  function start(silent = false) {
    videos.forEach(player => { if (player.video !== video) player.pause(); });
    requested = true;
    silentStart = silent;
    if (!video.hasAttribute('src') || video.error) {
      sources = getSources();
      sourceIndex = 0;
      loadSource();
    }
    return playSource(silentStart);
  }

  function toggle() {
    if (requested && !video.error && status.textContent !== '点击播放重试') pause();
    else start();
  }

  play.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  mute?.addEventListener('click', () => { video.muted = !video.muted; });
  fullscreen.addEventListener('click', async () => {
    try {
      if (!video.hasAttribute('src')) loadSource();
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.fullscreenEnabled && frame.requestFullscreen) {
        try { await frame.requestFullscreen(); }
        catch (error) {
          if (!video.webkitEnterFullscreen) throw error;
          video.webkitEnterFullscreen();
        }
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      } else setStatus('当前浏览器不支持全屏');
    } catch { setStatus('当前浏览器不支持全屏'); }
  });
  frame.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === frame;
    const label = active ? '退出全屏' : '全屏';
    fullscreen.title = label;
    fullscreen.setAttribute('aria-label', label);
    icon(fullscreen, active ? 'exitFullscreen' : 'fullscreen');
  });
  video.addEventListener('waiting', () => {
    if (!requested) return;
    clearTimeout(loadingTimeout);
    loadingTimeout = setTimeout(() => { if (requested) setStatus('视频加载中…'); }, 400);
  });
  video.addEventListener('playing', () => { clearTimeout(loadingTimeout); setStatus(''); });
  video.addEventListener('error', () => {
    if (sourceIndex + 1 < sources.length) {
      sourceIndex++;
      loadSource();
      if (requested) playSource(silentStart);
    } else {
      pause();
      setStatus('视频暂时无法播放，点击重试');
    }
  });
  for (const type of ['play', 'pause', 'volumechange']) video.addEventListener(type, updateControls);
  icon(fullscreen, 'fullscreen');
  updateControls();
  const player = { video, frame, pause, start };
  videos.push(player);
  return player;
}

function renderVideoCollections(items, container) {
  for (const [orientation, label] of [['portrait', '竖屏作品'], ['landscape', '横屏作品']]) {
    const selection = items.filter(item => (item.orientation || 'landscape') === orientation);
    if (!selection.length) continue;
    const section = document.createElement('section');
    section.className = `video-subsection ${orientation}-group`;
    section.innerHTML = `<div class="video-subheading"><h3>${label}</h3><span class="eyebrow">${selection.length} WORKS</span></div><div class="video-grid"></div>`;
    const grid = $('.video-grid', section);
    for (const item of selection) {
      const card = document.createElement('article');
      card.className = `video-card ${orientation}`;
      card.innerHTML = '<div class="media-frame" data-pointer-light></div><div class="video-meta"><div><h3></h3><p></p></div><time></time></div>';
      $('h3', card).textContent = item.title;
      $('p', card).textContent = item.type;
      $('time', card).textContent = timecode(item.duration);
      const frame = $('.media-frame', card);
      if (orientation === 'landscape' && item.width > 0 && item.height > 0) {
        frame.style.setProperty('--video-ratio', `${item.width} / ${item.height}`);
      }
      createPlayer(frame, item);
      grid.append(card);
    }
    container.append(section);
  }
}

function setupVideoVisibility() {
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting || document.fullscreenElement?.contains(entry.target)) continue;
        videos.find(player => player.video === entry.target)?.pause();
      }
    }, { threshold: .06 });
    videos.forEach(player => observer.observe(player.video));
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) videos.forEach(player => player.pause()); });
}

function bindHorizontalDrag(target, { move, finish, mouse = true }) {
  let gesture;
  let suppressClick = false;

  function begin(id, x, y, type) {
    suppressClick = false;
    gesture = { id, x, y, type, axis: null, dx: 0 };
  }

  function update(x, y, canCancel = true) {
    const dx = x - gesture.x;
    const dy = y - gesture.y;
    if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 4) {
      gesture.axis = canCancel && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    gesture.dx = dx;
    return gesture.axis === 'x';
  }

  function end(commit) {
    const ended = gesture;
    gesture = null;
    if (ended?.axis !== 'x') return;
    suppressClick = true;
    finish(ended.dx, commit);
  }

  // Cancel horizontal touch moves before native scrolling takes over. Leave vertical moves and pinch zoom to the browser.
  target.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return end(false);
    const touch = event.changedTouches[0];
    begin(touch.identifier, touch.clientX, touch.clientY, 'touch');
  }, { passive: true });
  target.addEventListener('touchmove', event => {
    if (gesture?.type !== 'touch') return;
    if (event.touches.length !== 1) return end(false);
    const touch = event.changedTouches[0];
    if (gesture.id !== touch.identifier || !update(touch.clientX, touch.clientY, event.cancelable)) return;
    if (!event.cancelable) return end(false);
    event.preventDefault();
    move(gesture.dx);
  }, { passive: false });
  target.addEventListener('touchend', event => {
    if (gesture?.type !== 'touch' || ![...event.changedTouches].some(touch => touch.identifier === gesture.id)) return;
    if (gesture.axis === 'x' && event.cancelable) event.preventDefault();
    end(true);
  }, { passive: false });
  target.addEventListener('touchcancel', () => { if (gesture?.type === 'touch') end(false); });

  target.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch') return;
    suppressClick = false;
    if (mouse || event.pointerType === 'pen') begin(event.pointerId, event.clientX, event.clientY, 'pointer');
  });
  target.addEventListener('pointermove', event => {
    if (gesture?.type !== 'pointer' || gesture.id !== event.pointerId) return;
    const wasDragging = gesture.axis === 'x';
    if (!update(event.clientX, event.clientY)) return;
    if (!wasDragging) target.setPointerCapture(event.pointerId);
    move(gesture.dx);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    target.addEventListener(type, event => {
      if (gesture?.type !== 'pointer' || gesture.id !== event.pointerId) return;
      if (type === 'lostpointercapture' && event.target !== target) return;
      if (type === 'pointerleave' && gesture.axis === 'x') return;
      end(type === 'pointerup');
    });
  }
  target.addEventListener('click', event => {
    if (!event.detail || !suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

function bindSwipe(target, advance, preview) {
  bindHorizontalDrag(target, {
    move: dx => preview(dx, true),
    finish(dx, commit) {
      preview(0, false);
      const threshold = Math.min(46, Math.max(28, target.clientWidth * .17));
      if (commit && Math.abs(dx) >= threshold) advance(dx < 0 ? 1 : -1);
    },
  });
}

function showSwipe(element, distance, active) {
  element.classList.toggle('is-dragging', active);
  element.style.setProperty('--swipe-x', `${distance}px`);
}

const viewer = $('#image-viewer');
let album;
let imageIndex = 0;
let sourceButton;
let imageMotion;

function updateViewer(direction = 0) {
  const item = album.images[imageIndex];
  const img = $('img', viewer);
  const label = `${album.title} · ${item.title}`;
  settleMotion(imageMotion);
  img.alt = label;
  img.onload = () => {
    if (direction && viewer.open) {
      imageMotion = runMotion(sequence => sequence.add(img, { opacity: [.72, 1], translateX: [direction * 18, 0], duration: beat.reveal / 2 }));
    }
  };
  normalImage(img, item.src, item.featured);
  $('#viewer-caption').textContent = label;
  $('.viewer-count', viewer).textContent = `${imageIndex + 1} / ${album.images.length}`;
}

function openViewer(group, index, button) {
  album = group;
  imageIndex = index;
  sourceButton = button;
  updateViewer();
  $('.viewer-prev', viewer).hidden = group.images.length < 2;
  $('.viewer-next', viewer).hidden = group.images.length < 2;
  if (!viewer.open) viewer.showModal();
}

function shiftViewer(delta) {
  if (album.images.length < 2) return;
  imageIndex = (imageIndex + delta + album.images.length) % album.images.length;
  updateViewer(delta);
}

function setupViewer() {
  $('.viewer-close', viewer).addEventListener('click', () => viewer.close());
  $('.viewer-prev', viewer).addEventListener('click', () => shiftViewer(-1));
  $('.viewer-next', viewer).addEventListener('click', () => shiftViewer(1));
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => {
    settleMotion(imageMotion);
    sourceButton?.focus({ preventScroll: true });
  });
  viewer.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    shiftViewer(event.key === 'ArrowLeft' ? -1 : 1);
  });
  const image = $('img', viewer);
  bindSwipe(image, shiftViewer, (dx, active) => showSwipe(image, dx * .6, active));
}

function renderShop(items) {
  const grid = $('#shop-grid');
  for (const group of items) {
    const card = document.createElement('article');
    card.className = 'shop-card';
    card.setAttribute('data-pointer-light', '');
    card.innerHTML = '<div class="shop-meta"><div><h3></h3><p></p></div><span class="shop-count"></span></div><div class="shop-gallery" role="group"><div class="shop-track"></div></div><div class="shop-controls"></div><div class="shop-dots" role="group" aria-label="选择图片"></div>';
    $('h3', card).textContent = group.title;
    $('p', card).textContent = group.type;
    const counter = $('.shop-count', card);
    counter.setAttribute('aria-live', 'polite');
    const gallery = $('.shop-gallery', card);
    gallery.setAttribute('aria-label', `${group.title}图集`);
    const track = $('.shop-track', card);
    const controls = $('.shop-dots', card);
    const total = group.images.length;
    let current = 0;
    const slides = [];
    const dots = [];
    const previous = makeButton('shop-arrow shop-prev', '上一张', '‹');
    const next = makeButton('shop-arrow shop-next', '下一张', '›');
    $('.shop-controls', card).append(previous, next);

    function select(index) {
      const activeSlideHadFocus = slides[current]?.contains(document.activeElement);
      current = (index + total) % total;
      track.style.setProperty('--slide', current);
      counter.textContent = `${current + 1} / ${total}`;
      for (let i = 0; i < total; i++) {
        const selected = i === current;
        slides[i].inert = !selected;
        slides[i].setAttribute('aria-hidden', String(!selected));
        dots[i].setAttribute('aria-current', String(selected));
        if (selected || Math.abs(i - current) === 1) {
          const image = $('img', slides[i]);
          if (!image.hasAttribute('src')) normalImage(image, group.images[i].src);
        }
      }
      if (activeSlideHadFocus) slides[current].focus({ preventScroll: true });
    }

    group.images.forEach((item, index) => {
      const slide = makeButton('shop-gallery-slide', `查看 ${group.title} 第 ${index + 1} 张大图`);
      const image = document.createElement('img');
      image.alt = item.title;
      image.loading = 'lazy';
      image.draggable = false;
      slide.append(image);
      slide.addEventListener('click', () => openViewer(group, index, slide));
      track.append(slide);
      slides.push(slide);
      const dot = makeButton('shop-dot', `切换到第 ${index + 1} 张`);
      dot.addEventListener('click', () => select(index));
      controls.append(dot);
      dots.push(dot);
    });
    previous.addEventListener('click', () => select(current - 1));
    next.addEventListener('click', () => select(current + 1));
    bindSwipe(gallery, direction => {
      const nextIndex = current + direction;
      if (nextIndex >= 0 && nextIndex < total) select(nextIndex);
    }, (dx, active) => {
      const atEdge = (dx > 0 && current === 0) || (dx < 0 && current === total - 1);
      showSwipe(track, atEdge ? dx * .28 : dx, active);
    });
    card.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      select(current + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    select(0);
    grid.append(card);
  }
}

function renderBrand(items) {
  const showcase = $('#brand-grid');
  const group = { title: '创维 IP', images: items };
  items.forEach((item, index) => {
    const tile = makeButton(item.featured ? 'brand-tile brand-tile-featured' : 'brand-tile', `查看 ${item.title} 大图`);
    tile.setAttribute('data-pointer-light', '');
    const image = document.createElement('img');
    const caption = document.createElement('span');
    image.loading = 'lazy';
    image.alt = item.title;
    caption.textContent = item.title;
    normalImage(image, item.src, item.featured);
    tile.append(image, caption);
    tile.addEventListener('click', () => openViewer(group, index, tile));
    showcase.append(tile);
  });
}

function setupTheme() {
  const toggle = $('#theme-toggle');
  const root = document.documentElement;
  function apply(theme) {
    root.dataset.theme = theme;
    toggle.setAttribute('aria-pressed', String(theme === 'light'));
    $('meta[name="theme-color"]').content = theme === 'light' ? '#f1f4fa' : '#090b10';
  }
  try { if (localStorage.getItem('portfolio-theme') === 'light') apply('light'); } catch { /* Storage can be disabled. */ }
  toggle.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    apply(next);
    try { localStorage.setItem('portfolio-theme', next); } catch { /* The theme still applies in this tab. */ }
  });
}

function setupNavigation() {
  const header = $('.site-header');
  const bar = $('.topbar');
  const menu = $('#mobile-menu');
  const nav = $('#portfolio-nav');
  const links = $$('a', nav);
  const sections = links.map(link => $(link.hash));
  const scene = $('#scene-current');
  const backToTop = $('.back-to-top');
  const wideNav = matchMedia('(min-width: 901px)');
  scene.parentElement.hidden = false;
  $('.scene-total').textContent = ` / ${String(sections.length).padStart(2, '0')}`;
  const progress = document.createElement('span');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  header.append(progress);
  let active = -1;
  let scrollFrame = 0;
  let hoveredLink;
  let sceneMotion;

  function setMenu(open) {
    bar.classList.toggle('mobile-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? '收起导航' : '展开导航');
  }
  menu.addEventListener('click', () => setMenu(!bar.classList.contains('mobile-open')));
  links.forEach(link => link.addEventListener('click', () => {
    if (!bar.classList.contains('mobile-open')) return;
    setMenu(false);
    $(link.hash).focus({ preventScroll: true });
  }));
  sections.forEach(section => { section.tabIndex = -1; });
  header.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !bar.classList.contains('mobile-open')) return;
    setMenu(false);
    menu.focus();
  });
  document.addEventListener('pointerdown', event => {
    if (!header.contains(event.target) && bar.classList.contains('mobile-open')) setMenu(false);
  });
  matchMedia('(max-width: 900px)').addEventListener('change', () => setMenu(false));

  function updateUnderline() {
    const link = hoveredLink || $('a:focus-visible', nav) || links[active];
    nav.classList.toggle('has-highlight', Boolean(link && wideNav.matches));
    if (!link || !wideNav.matches) return;
    nav.style.setProperty('--nav-x', `${link.offsetLeft + 8}px`);
    nav.style.setProperty('--nav-width', Math.max(1, link.offsetWidth - 16));
  }
  nav.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    hoveredLink = event.target.closest('a');
    updateUnderline();
  });
  nav.addEventListener('pointerleave', () => { hoveredLink = null; updateUnderline(); });
  nav.addEventListener('focusin', updateUnderline);
  nav.addEventListener('focusout', () => queueMicrotask(updateUnderline));
  wideNav.addEventListener('change', () => { hoveredLink = null; updateUnderline(); });

  function updatePosition() {
    scrollFrame = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    const amount = max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0;
    progress.style.setProperty('--page-progress', amount.toFixed(4));
    backToTop.hidden = scrollY < innerHeight * .65;
    let index = -1;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= Math.max(100, innerHeight * .31)) index = i; });
    if (index === active) return;
    links[active]?.removeAttribute('aria-current');
    sections[active]?.classList.remove('is-current');
    links[index]?.setAttribute('aria-current', 'location');
    sections[index]?.classList.add('is-current');
    const direction = index > active ? 1 : -1;
    active = index;
    settleMotion(sceneMotion);
    scene.textContent = String(index + 1).padStart(2, '0');
    sceneMotion = runMotion(sequence => sequence.add(scene, { opacity: [.65, 1], translateY: [direction * 8, 0], duration: beat.control }));
    updateUnderline();
  }
  const schedule = () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(updatePosition); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', () => { schedule(); updateUnderline(); }, { passive: true });
  addEventListener('hashchange', schedule);
  updatePosition();
  return schedule;
}

function setupCopy() {
  const button = $('.copy-wechat');
  const label = $('.button-text', button);
  const toast = $('.toast');
  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.setAttribute('data-copied', '');
      label.textContent = '已复制';
      toast.textContent = '微信号已复制';
    } catch {
      toast.textContent = `微信：${button.dataset.copy}`;
    }
    toast.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => {
      toast.classList.remove('show');
      button.removeAttribute('data-copied');
      label.textContent = '复制微信';
    }, 1800);
  });
}

function setupPointerLight() {
  const main = $('main');
  const mouseInput = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  let active;
  let pending;
  let frame = 0;

  function clear() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = null;
    active?.classList.remove('has-pointer-light');
    active = null;
  }

  main.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !mouseInput.matches || reducedMotion.matches) return;
    const target = event.target.closest('[data-pointer-light]');
    if (!target || document.fullscreenElement || viewer.open) return;
    pending = { target, x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { target, x, y } = pending;
      pending = null;
      const { left, top, width, height } = target.getBoundingClientRect();
      const localX = x - left;
      const localY = y - top;
      if (localX < 0 || localY < 0 || localX > width || localY > height) return clear();
      if (target !== active) active?.classList.remove('has-pointer-light');
      active = target;
      target.style.setProperty('--light-x', `${localX}px`);
      target.style.setProperty('--light-y', `${localY}px`);
      target.classList.add('has-pointer-light');
    });
  }, { passive: true });

  main.addEventListener('pointerout', event => {
    const target = pending?.target || active;
    if (target?.contains(event.target) && !target.contains(event.relatedTarget)) clear();
  });
  main.addEventListener('pointercancel', clear);
  addEventListener('scroll', clear, { passive: true });
  addEventListener('resize', clear, { passive: true });
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  document.addEventListener('fullscreenchange', clear);
  reducedMotion.addEventListener('change', clear);
  mouseInput.addEventListener('change', clear);
}

function setupPageMotion() {
  if (!window.anime) return;
  const compact = matchMedia('(max-width: 560px)').matches;
  const reveal = compact ? 340 : beat.reveal;
  const hero = $('.hero');
  if (hero.getBoundingClientRect().bottom > 0 && !location.hash && !hero.matches(':focus-within')) {
    const intro = runMotion((sequence, anime) => sequence
      .label('open', 0)
      .add($('.reel-shutter'), { scaleX: [1, 0], duration: compact ? 560 : beat.opener }, 'open')
      .add($$('[data-title-line]', hero), { translateY: ['105%', '0%'], duration: reveal, delay: anime.stagger(compact ? 60 : beat.stagger) }, 'open')
      .label('copy', 110)
      .add($$('[data-intro-copy]', hero), { opacity: [.62, 1], translateY: [12, 0], duration: reveal, delay: anime.stagger(compact ? 60 : beat.stagger) }, 'copy'));
    const finish = () => settleMotion(intro);
    hero.addEventListener('focusin', finish, { once: true });
    hero.addEventListener('pointerdown', finish, { once: true });
  }

  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (target.matches(':focus-within')) continue;
      const rule = $('.chapter-rule', target);
      runMotion(sequence => {
        sequence.add($('[data-title-line]', target), { translateY: [compact ? '28%' : '78%', '0%'], duration: reveal }, 0)
          .add($('.chapter-code', target), { opacity: [.5, 1], duration: beat.control }, 0);
        if (rule) sequence.add(rule, { scaleX: [0, 1], duration: reveal }, 75);
      });
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: .12 });
  $$('.section-heading').forEach(target => observer.observe(target));
}

async function init() {
  setupTheme();
  setupViewer();
  setupCopy();
  setupPointerLight();
  window.setupChapterObjects?.(reducedMotion, bindHorizontalDrag);
  const syncNavigation = setupNavigation();
  const reel = $('#hero-media');
  try {
    const manifest = window.__PORTFOLIO_ASSETS__ || await fetch('assets.json').then(response => {
      if (!response.ok) throw new Error('Portfolio manifest request failed');
      return response.json();
    });
    const hero = createPlayer(reel, manifest.hero, true);
    $('#hero-duration').textContent = timecode(manifest.hero.duration);
    renderVideoCollections(manifest.aigc, $('#aigc-grid'));
    renderVideoCollections(manifest.three_d, $('#three-d-grid'));
    renderShop(manifest.shop);
    renderBrand(manifest.brand_ip || []);
    setupVideoVisibility();
    setupPageMotion();
    syncNavigation();
    const coverRect = reel.getBoundingClientRect();
    if (!document.hidden && !reducedMotion.matches && coverRect.top < innerHeight && coverRect.bottom > 0) hero.start(true);
  } catch (error) {
    console.error(error);
    $$('#aigc-grid, #three-d-grid, #shop-grid, #brand-grid').forEach(container => {
      const message = document.createElement('p');
      message.className = 'loading';
      message.textContent = '作品暂时无法载入，请刷新页面重试。';
      container.replaceChildren(message);
    });
  }
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js?v=sequence-18').catch(() => {}));
}

init();
