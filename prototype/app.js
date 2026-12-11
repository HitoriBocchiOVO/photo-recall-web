/* photo-recall 原型交互：tab 切页 / 图片显影 / 横滑指示 / 大图查看 */
(function () {
  'use strict';

  /* ---------- 1. 图片懒加载 + 显影 ---------- */
  function hydrate(el) {
    var src = el.getAttribute('data-src');
    if (!src) return;
    var img = new Image();
    img.onload = function () {
      el.style.backgroundImage = 'url("' + src + '")';
      el.classList.remove('loading');
    };
    img.onerror = function () {
      // 断网也不留白：给一个渐变占位，原型不至于难看
      el.style.backgroundImage =
        'linear-gradient(135deg,#2a2c36,#14151c)';
      el.classList.remove('loading');
    };
    img.src = src;
  }
  document.querySelectorAll('[data-src]').forEach(hydrate);

  /* ---------- 2. tab 切页 ---------- */
  var tabs = document.querySelectorAll('.tab');
  var screens = {
    memory: document.getElementById('scr-memory'),
    timeline: document.getElementById('scr-timeline')
  };
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-tab');
      tabs.forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      Object.keys(screens).forEach(function (k) {
        screens[k].classList.toggle('active', k === key);
      });
    });
  });

  /* ---------- 3. 横滑指示点 ---------- */
  var rail = document.getElementById('rail');
  var dots = Array.prototype.slice.call(document.querySelectorAll('#dots i'));
  if (rail && dots.length) {
    rail.addEventListener('scroll', function () {
      var cardW = rail.querySelector('.card').offsetWidth + 12;
      var idx = Math.round(rail.scrollLeft / cardW);
      dots.forEach(function (d, i) { d.classList.toggle('on', i === Math.max(0, Math.min(idx, dots.length - 1))); });
    }, { passive: true });
  }

  /* ---------- 4. 点卡片看大图 ---------- */
  var viewer = document.getElementById('viewer');
  var viewerImg = document.getElementById('viewerImg');
  var viewerClose = document.getElementById('viewerClose');

  function openViewer(card) {
    var box = card.querySelector('.card-img');
    var bg = box.style.backgroundImage;
    viewerImg.classList.add('loading');
    viewerImg.style.backgroundImage = bg;
    // 用同一张图再走一次显影，模拟真机加载
    setTimeout(function () { viewerImg.classList.remove('loading'); }, 30);
    viewer.classList.add('on');
  }

  document.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('click', function () { openViewer(card); });
  });
  document.querySelectorAll('.g').forEach(function (g) {
    g.addEventListener('click', function () {
      var bg = g.style.backgroundImage;
      viewerImg.classList.add('loading');
      viewerImg.style.backgroundImage = bg;
      setTimeout(function () { viewerImg.classList.remove('loading'); }, 30);
      viewer.classList.add('on');
    });
  });

  if (viewerClose) {
    viewerClose.addEventListener('click', function () { viewer.classList.remove('on'); });
  }
  if (viewer) {
    viewer.addEventListener('click', function (e) {
      if (e.target === viewer) viewer.classList.remove('on');
    });
  }
})();
