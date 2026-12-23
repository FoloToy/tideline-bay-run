/* Two small helpers for machines we cannot sit in front of. "?perf=1" in the address shows how the race is running, and a
   click copies it. And a browser that draws on the processor alone says so, because no setting of ours makes that quick. */
window.BayGauge = (() => {
  'use strict';
  const wanted = /[?&#]perf(=1)?\b/.test(location.search + location.hash);
  let course = null, panel = null, gaps = [], last = 0, drawn = 0, stalls = [], seen = 0, text = '', chip = '';
  function card(r) {
    try { const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) { return ''; }
  }
  const software = (name) => /swiftshader|basic render|llvmpipe|softpipe|software/i.test(name);
  function warn() {
    if (document.getElementById('no-gpu')) return;
    const box = document.createElement('div'), line = document.createElement('p'), shut = document.createElement('button');
    box.id = 'no-gpu'; box.setAttribute('role', 'status');
    line.textContent = '浏览器没有用上显卡，画面会很卡。请在浏览器设置里打开“使用图形加速”，再重启浏览器。';
    shut.type = 'button'; shut.textContent = '知道了'; shut.onclick = () => box.remove();
    box.append(line, shut); document.body.append(box);
  }
  function browser() {
    const ua = navigator.userAgent, m = ua.match(/(Edg|OPR|Chrome|Firefox|Version)\/(\d+)/g) || [], os = (ua.match(/\(([^)]*)\)/) || [])[1] || '';
    return (m.pop() || '?') + ' · ' + os.split(';').slice(0, 2).join(';');
  }
  function write(race) {
    const g = gaps.slice().sort((a, b) => a - b), n = g.length; if (!n) return;
    const sum = g.reduce((a, b) => a + b, 0), lens = course.lens, p = lens?.pace || {}, load = lens?.load || {}, one = (v) => v == null ? '-' : v.toFixed(1);
    text = [
      '显卡  ' + chip,
      '浏览器  ' + browser() + ' · ' + (navigator.hardwareConcurrency || '?') + ' 线程',
      '帧率  ' + (n * 1000 / sum).toFixed(0) + ' · 95% 帧 ' + one(g[Math.floor(n * .95)]) + 'ms · 最长 ' + one(g[n - 1]) + 'ms',
      '屏幕  ' + (1000 / (p.tick || 16.7)).toFixed(0) + 'Hz · 每 ' + (p.skip || 1) + ' 次刷新画一帧 · ' + innerWidth + '×' + innerHeight + ' @' + devicePixelRatio,
      '画面  ' + (lens?.active ? (lens.rung < 0 ? '电影' : (lens.clear ? '流畅 ' : '') + '第 ' + lens.rung + ' 档') + ' · ' + (lens.frame?.width || 0) + '×' + (lens.frame?.height || 0) : '简化画面') + ' · 着色器 ' + (course.r?.info.programs?.length ?? '-'),
      '耗时  显卡 ' + one(load.gpu) + 'ms · 脚本 ' + one(load.work) + 'ms · 晚到 ' + (load.missed == null ? '-' : Math.round(load.missed * 100) + '%'),
      '卡顿  ' + (stalls.length ? stalls.slice(-6).map((s) => s.join('s ') + 'ms').join('，') : '无')
    ].join('\n');
    panel.firstChild.textContent = text;
  }
  function show() {
    panel = document.createElement('button'); panel.id = 'perf'; panel.type = 'button'; panel.title = '点一下复制';
    panel.append(document.createElement('pre')); panel.firstChild.textContent = '性能读数：发车后显示';
    panel.onclick = (e) => {
      e.stopPropagation(); panel.blur();
      const done = () => { panel.dataset.copied = ''; setTimeout(() => delete panel.dataset.copied, 1200); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => {});
      else { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) {} t.remove(); }
    };
    document.body.append(panel);
  }
  return {
    watch(c) { course = c; if (wanted) show(); },
    // Called once the graphics context exists.
    ready() { chip = card(course?.r); if (software(chip)) warn(); },
    // Called after every frame that was drawn.
    frame(now, race) {
      if (!panel) return;
      if (!chip) chip = card(course.r);
      const ms = now - last; last = now;
      if (race !== seen) { seen = race; gaps = []; stalls = []; drawn = now; return; }
      if (ms > 2000) return;
      gaps.push(ms); if (gaps.length > 300) gaps.shift();
      if (ms > 80) stalls.push([race.time.toFixed(1), Math.round(ms)]);
      if (now - drawn > 500) { drawn = now; write(race); }
    },
    software
  };
})();
