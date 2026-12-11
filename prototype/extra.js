/* 追加交互：导入流程模拟 + 空态切换 */
(function () {
  'use strict';

  /* ================= 1. 空态演示（URL 加 #empty） ================= */
  function applyEmpty() {
    var isEmpty = location.hash === '#empty';
    document.body.classList.toggle('is-empty', isEmpty);
  }
  applyEmpty();
  window.addEventListener('hashchange', applyEmpty);

  /* ================= 2. 导入流程 ================= */
  var sheet = document.getElementById('importSheet');
  var ring = document.getElementById('ring');
  var ringPct = document.getElementById('ringPct');
  var impTitle = document.getElementById('impTitle');
  var impSub = document.getElementById('impSub');
  var impStat = document.getElementById('impStat');
  var impNote = document.getElementById('impNote');
  var impAction = document.getElementById('impAction');
  var steps = Array.prototype.slice.call(document.querySelectorAll('#steps li'));
  var timer = null;

  var TOTAL = 1284;   // 相册总张数
  var UNIQUE = 1102;  // 去重后

  function setStep(idx) {
    steps.forEach(function (li, i) {
      li.classList.toggle('on', i === idx);
      li.classList.toggle('done', i < idx);
    });
  }
  function setPct(p) {
    var v = Math.max(0, Math.min(100, Math.round(p)));
    ring.style.setProperty('--p', v);
    ringPct.textContent = v + '%';
  }

  // 三个阶段的文案与节奏（真机上由服务端进度驱动）
  var phases = [
    { step: 0, title: '正在扫描相册', sub: '这一步只读本地，不上传任何图片',
      from: 0, to: 100, ms: 2600,
      stat: function (p) { return '已扫描 ' + Math.round(TOTAL * p / 100) + ' 张 · 去重后 0 张'; } },
    { step: 1, title: '正在去重', sub: '连拍、截图、压缩过的副本会被自动合并',
      from: 0, to: 100, ms: 1800,
      stat: function (p) { return TOTAL + ' 张里挑出 ' + Math.round(TOTAL - (TOTAL - UNIQUE) * p / 100) + ' 张' + (p >= 100 ? '，去掉 ' + (TOTAL - UNIQUE) + ' 张重复' : ''); } },
    { step: 2, title: '正在上传缩略图', sub: '只传缩略图，不传原图 —— 这是省流量的关键',
      from: 0, to: 100, ms: 3200,
      stat: function (p) { return UNIQUE + ' 张待传 · 已完成 ' + Math.round(UNIQUE * p / 100) + ' 张'; } }
  ];

  function runPhase(i) {
    if (i >= phases.length) { finish(); return; }
    var ph = phases[i];
    setStep(ph.step);
    impTitle.textContent = ph.title;
    impSub.textContent = ph.sub;
    var start = performance.now();
    clearInterval(timer);
    timer = setInterval(function () {
      var p = Math.min(100, (performance.now() - start) / ph.ms * 100);
      setPct(p);
      impStat.textContent = ph.stat(p);
      if (p >= 100) { clearInterval(timer); setTimeout(function () { runPhase(i + 1); }, 380); }
    }, 60);
  }

  function finish() {
    setStep(3);
    setPct(100);
    impTitle.textContent = '都就位了';
    impSub.textContent = '以后每天 20:00 给你看一张过去的今天';
    impStat.textContent = UNIQUE + ' 张已就位 · 跳过 ' + (TOTAL - UNIQUE) + ' 张重复';
    impNote.textContent = '这些照片只在你自己的账号里，不会出现在任何公开位置';
    impAction.textContent = '去看那年今日';
    impAction.disabled = false;
    impAction.dataset.done = '1';
  }

  function resetImport() {
    clearInterval(timer);
    setPct(0);
    setStep(0);
    impTitle.textContent = '正在扫描相册';
    impSub.textContent = '这一步只读本地，不上传任何图片';
    impStat.textContent = '已扫描 0 张 · 去重后 0 张';
    impNote.textContent = '屏幕可以关掉，导入会在后台继续 —— 但别关掉 App';
    impAction.textContent = '放到后台继续';
    impAction.disabled = false;
    delete impAction.dataset.done;
  }

  function openImport() {
    resetImport();
    sheet.classList.add('on');
    setTimeout(function () { runPhase(0); }, 220);
  }
  function closeImport() {
    clearInterval(timer);
    sheet.classList.remove('on');
  }

  var btnImport = document.getElementById('btnImport');
  if (btnImport) btnImport.addEventListener('click', openImport);
  var impClose = document.getElementById('impClose');
  if (impClose) impClose.addEventListener('click', closeImport);

  if (impAction) {
    impAction.addEventListener('click', function () {
      if (impAction.dataset.done === '1') {
        // 完成后回首屏看回忆
        closeImport();
        document.querySelectorAll('.tab')[0].click();
      } else {
        closeImport();  // 模拟"放后台"：只是收起浮层
      }
    });
  }
})();
