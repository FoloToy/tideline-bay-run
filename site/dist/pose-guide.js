/* Player's view of the AI Passport. Portrait top points to the player's right in landscape. */
(() => {
  'use strict';
  const phases = {
    center: ['直立巡航', '屏幕正对自己，两手同高，手柄直立'],
    grip: ['握好手柄', '双手握住短边，将屏幕竖到自己面前'],
    item: ['扔道具', '从底边按下最左边的实体键'],
    left: ['左转', '像转方向盘，左手低、右手高'],
    right: ['右转', '像转方向盘，右手低、左手高'],
    up: ['加速', '两手同高，将 USB-C 上边朝赛道向前压下'],
    down: ['刹车', '两手同高，将 USB-C 上边往自己拉回、抬起']
  };
  const colors = { ink: '#233e43', sub: '#3e5b5a', up: '#007b70', down: '#bc492e', muted: '#66807b' };
  let nextId = 0;

  function label(x, y, words, size = 13, color = colors.ink, anchor = 'middle', weight = 650) {
    return '<text x="' + x + '" y="' + y + '" fill="' + color + '" text-anchor="' + anchor +
      '" font-size="' + size + '" font-weight="' + weight + '">' + words + '</text>';
  }
  function arrow(x, start, end, color) {
    const sign = Math.sign(end - start);
    return '<g fill="' + color + '" stroke-linecap="round"><path d="M' + x + ' ' + start +
      'V' + (end - 6 * sign) + '" stroke="#f8faf4" stroke-width="8"/><path d="M' + x + ' ' + start +
      'V' + (end - 6 * sign) + '" stroke="' + color + '" stroke-width="4.6"/><path d="M' +
      (x - 7) + ' ' + (end - 9 * sign) + 'h14l-7 ' + (9 * sign) + 'Z" stroke="#f4f6ef" stroke-width="1.1" stroke-linejoin="round"/></g>';
  }
  const f = n => Math.round(n * 1000) / 1000;
  // Local z follows the screen downwards, h points from the LCD towards the player.
  // Tilt around the bottom long edge; positive tilt pushes the USB edge away.
  function projection(phase, amount) {
    const roll = (phase === 'left' ? .25 : phase === 'right' ? -.25 : 0)*amount;
    const pitch = (phase === 'up' ? .60 : phase === 'down' ? -.61 : 0)*amount;
    return (x,z,h=0) => {
      const height = (60-z)*Math.cos(pitch) + h*Math.sin(pitch);
      const depth = (z-60)*Math.sin(pitch) + h*Math.cos(pitch);
      const vertical = height - 60;
      return [f(142 + .83*(x*Math.cos(roll)-vertical*Math.sin(roll))),
        f(93 - .81*(vertical*Math.cos(roll)+x*Math.sin(roll)) + .20*depth)];
    };
  }
  function matrix(project, h) {
    const [x, y] = project(0, 0, h);
    const [xx, xy] = project(1, 0, h);
    const [zx, zy] = project(0, 1, h);
    return 'matrix(' + [f(xx - x), f(xy - y), f(zx - x), f(zy - y), x, y].join(' ') + ')';
  }
  // Local device artwork follows the case front and orthographic views.
  function device(id, project, upright=false, press=0) {
    const face = matrix(project, 0);
    const under = matrix(project, -11);
    const lowerLeft = project(-94, 51, -9);
    const lowerRight = project(94, 51, -9);
    const slots = Array.from({length:6}, (_, i) => '<path d="M' + (-82 + i * 4) + ' 32l5 -5" />').join('');
    const screws = [[-90,-51],[-90,51],[88,-51],[88,51]].map(([x,z]) =>
      '<circle cx="' + x + '" cy="' + z + '" r="2.1" fill="#b9c7c1"/><path d="M' + (x-1) + ' ' + (z+.6) + 'l2 -1.2" stroke="#375355" stroke-width=".8"/>').join('');
    const keys = [3, 34, 65].map(x => {
      const edge = (upright ? 61.8 : 58) - (x===3 ? press*3.6 : 0);
      const a = project(x-7, edge, -2), b = project(x+7, edge, -2);
      return '<path d="M' + a + 'L' + b + '" stroke="#24393a" stroke-width="5.4" stroke-linecap="round"/><path d="M' + a + 'L' + b + '" stroke="#ffd28d" stroke-width="3.4" stroke-linecap="round"/>';
    }).join('');
    const port = upright ? '<path d="M'+project(-26,-61,-3)+'L'+project(-11,-61,-3)+'" stroke="#89c3b3" stroke-width="5.5" stroke-linecap="round"/><path d="M'+project(-26,-61,-3)+'L'+project(-11,-61,-3)+'" stroke="#213b40" stroke-width="3.2" stroke-linecap="round"/>' : '';
    return '<g transform="' + under + '"><rect x="-100" y="-60" width="200" height="120" rx="12" fill="#2b4145" stroke="#172f38" stroke-width="2"/></g>' +
      '<path d="M' + lowerLeft + 'L' + lowerRight + '" stroke="#6b807d" stroke-width="1"/>' +
      '<g transform="' + face + '"><rect x="-100" y="-60" width="200" height="120" rx="12" fill="url(#'+id+'case)" stroke="#223f47" stroke-width="2.5"/>' +
      '<rect x="-96" y="-56" width="192" height="112" rx="9.5" fill="none" stroke="#cad1be" stroke-width="1.3" opacity=".75"/>' +
      '<rect x="-87" y="-50" width="47" height="74" rx="4" fill="#354a4c" stroke="#88958b"/>' +
      '<rect x="-35" y="-49" width="106" height="88" rx="5" fill="#34474a" stroke="#91a096" stroke-width="1.3"/>' +
      '<rect x="-20" y="-43" width="80" height="65" rx="5" fill="#122f37" stroke="#172d33" stroke-width="3.1"/>' +
      '<rect x="-17" y="-40" width="74" height="59" rx="3" fill="url(#'+id+'lcd)"/>' +
      '<path d="M-14 6l16-19 9 10 12-15L53 7v9h-67Z" fill="#3c7376"/><path d="M3 16l18-19h7l-4 19" fill="#9ccebe"/>' +
      '<path d="M-12 -32h13m-13 5h7" stroke="#aad5c6" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="17" cy="39" r="3.3" fill="#293f42" stroke="#9ca99d"/>' +
      '<rect x="78" y="-14" width="8" height="28" rx="4" fill="#d8e0d4" stroke="#263f43" stroke-width="2"/>' +
      '<rect x="-86" y="23" width="35" height="13" rx="6" fill="#253c41"/><g stroke="#6e8079" stroke-width="1.4">' + slots + '</g>' + screws +
      '</g>' + port + keys;
  }

  function hands(project, front, portrait = false) {
    return [-1, 1].map(side => {
      const [x,y] = project(side * (portrait ? 54 : 97), portrait ? 19 : 13);
      const skin = 'fill="#e6af8e" stroke="#775c51" stroke-width="1.6" stroke-linejoin="round"';
      // One hand is drawn in right-end local coordinates and reflected for the opposite grip.
      return '<g transform="translate(' + x + ' ' + y + ') scale(' + side + ' .75)">' + (front
        ? '<path d="M26 14c-5-4-9-7-14-12L6-5c-3-3-7-4-10-2-4 2-4 6-1 10l11 14c4 5 8 9 15 12" ' + skin + '/><path d="M-2-3c2-1 4 0 6 2" fill="none" stroke="#f7d1b6" stroke-width="2.4" stroke-linecap="round"/>'
        : '<path d="M12 48l-8-13c-4-6-6-15-5-23L1-9c1-6 3-11 7-11 4 0 5 3 5 8v3c1-8 3-11 6-11 4 0 6 3 5 9 2-6 6-7 9-5s3 8 1 13c4-1 7 2 6 8l-3 19c-1 7 0 12 4 18l5 8-25 13Z" ' + skin + '/>' +
          '<path d="M10 43l24-12 14 23-24 13Z" fill="#397777" stroke="#254d52" stroke-width="1.5"/><path d="M15 47l22-11" fill="none" stroke="#91b7a4" stroke-width="2"/>' ) + '</g>';
    }).join('');
  }
  function trim() {
    return '<path d="M40 72h360M40 110h360M40 148h360" stroke="#cbd7cf" stroke-width=".8" stroke-dasharray="2 7"/>' +
      '<path d="M168 14h-17m121 0h17" stroke="#a4b8ae" stroke-width="1.3"/>';
  }

  function sideView(phase, amount) {
    const accel = phase==='up', brake = phase==='down';
    const sign = accel ? 1 : brake ? -1 : 0;
    const color = accel ? colors.up : brake ? colors.down : colors.ink;
    const x = 356, y = 133, angle = phase==='grip' ? .54*(1-amount) : sign*.61*amount;
    const tipX = f(x + 74*Math.sin(angle)), tipY = f(y - 74*Math.cos(angle));
    const arrowX = x + sign*36;
    const motion = !sign ? '' :
      '<path d="M'+x+' 47Q'+(x+sign*25)+' 45 '+arrowX+' 58" stroke="'+color+'" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M'+(arrowX-sign*8)+' 58l'+(sign*10)+' 3 '+(-sign*1)+' -10" fill="none" stroke="'+color+'" stroke-width="3.5" stroke-linejoin="round"/>';
    return '<rect x="277" y="7" width="156" height="171" rx="8" fill="#e4ebe3" stroke="#c1d1c6"/>' +
      label(355,28,'从手柄侧面看',14,colors.sub) +
      '<path d="M289 140h132" stroke="#a9bdb1" stroke-width="1.1"/>' +
      '<path d="M'+x+' 134V54" stroke="#90a59c" stroke-dasharray="3 4" stroke-linecap="round" stroke-width="2"/>' +
      '<path d="M'+x+' '+y+'L'+tipX+' '+tipY+'" stroke="#203b41" stroke-width="10.5" stroke-linecap="round"/>' +
      '<path d="M'+(x-2)+' '+(y-3)+'L'+(tipX-2)+' '+(tipY+4)+'" stroke="#7da69c" stroke-width="2.5" stroke-linecap="round"/>' +
      '<circle cx="'+tipX+'" cy="'+tipY+'" r="4.8" fill="'+color+'" stroke="#f3f4e8" stroke-width="1.4"/><circle cx="'+x+'" cy="'+y+'" r="3.2" fill="#f5c886"/>' + motion +
      '<g fill="none" stroke="#658279" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M294 138v-3q1-5 7-5t7 5v3"/><path d="M301 119q5 0 5 4l2 2-2 1v2q-6 3-9-3v-3q1-3 4-3Z"/><path d="M407 138v-18l12 2-3 4 3 3-12-2"/></g>' +
      label(301,159,'自己',13,colors.sub) + label(411,159,'赛道',13,colors.sub) +
      label(356,166,sign ? (accel?'向前压':'往回拉') : '直立',13,color);
  }

  function itemDetail(id,amount) {
    const fingerY=f(148-10*amount),buttonY=f(83-3.5*amount),rise=f(17*amount);
    return '<rect x="277" y="7" width="156" height="171" rx="8" fill="#e4ebe3" stroke="#c1d1c6"/>'+
      label(355,28,'底部按键特写',14,colors.sub)+
      '<path d="M291 48h128v30q0 8-8 8H299q-8 0-8-8Z" fill="url(#'+id+'case)" stroke="#2a4546" stroke-width="2"/>'+
      '<path d="M296 74h118" stroke="#c2d5c5"/>'+
      '<g transform="translate(0 '+f(buttonY-83)+')"><path d="M301 84h21" stroke="#344846" stroke-width="9" stroke-linecap="round"/>'+
      '<path d="M302 85h19" stroke="#f5ae58" stroke-width="5" stroke-linecap="round"/></g>'+
      '<path d="M343 85h18m22 0h19" stroke="#314d4c" stroke-width="7" stroke-linecap="round"/>'+
      '<path d="M343 85h18m22 0h19" stroke="#b7bfa5" stroke-width="3" stroke-linecap="round"/>'+
      '<g transform="translate(0 '+f(fingerY-148)+')"><path d="M294 145q-1-7 1-14l8-29q1-6 7-6t7 8l-3 16 9-2q8 1 9 9l1 12-13 15Z" fill="#e6af8e" stroke="#795c51" stroke-width="1.6"/>'+
      '<path d="M294 146l26 7-3 11-27-9Z" fill="#397777" stroke="#254d52"/>'+
      '<path d="M306 106l1-5q2-4 5 0l-1 7" fill="#f6d4be"/></g>'+
      '<g transform="translate('+f(amount*16)+' '+f(-rise)+')"><path d="M343 137l19-8m-14 13 15-7" stroke="#82ada0" stroke-width="2" stroke-linecap="round"/>'+
      '<ellipse cx="375" cy="127" rx="15" ry="6" transform="rotate(-20 375 127)" fill="#e8ac59" stroke="#6f5636" stroke-width="1.6"/>'+
      '<path d="M362 130q11 1 24-9" fill="none" stroke="#fff1b5" stroke-width="2"/></g>'+
      label(372,165,'按下投出',13,colors.sub);
  }

  function dualArt(id, phase, amount) {
    const lifting=phase==='grip',item=phase==='item';
    const project = lifting ? projection('up',.88*(1-amount)) : projection(phase, amount);
    const turning = phase==='left' || phase==='right';
    const color = phase==='up' ? colors.up : phase==='down' ? colors.down : colors.ink;
    let guides = '';
    if (turning) {
      for (const side of [-1,1]) {
        const high = phase==='left' ? side===1 : side===-1;
        const x=142+side*124;
        guides += arrow(x,high?65:40,high?41:65,high?colors.up:colors.down);
        guides += label(x,83,high?'高':'低',13,high?colors.up:colors.down);
      }
    }
    return '<path d="M21 59h241M21 97h241M21 135h241" stroke="#cad8cd" stroke-width=".8" stroke-dasharray="2 6"/>'+
      label(141,22,'屏幕朝自己 · USB-C 在上',14,colors.sub) +
      hands(project,false) + device(id,project,true,item?amount:0) + hands(project,true) + guides +
      label(142,174,'三键在底边，朝向地面',13,colors.sub) + '<g data-side-view>'+(item?itemDetail(id,amount):sideView(phase,amount))+'</g>' +
      '<g data-figure-caption><path d="M14 187h412" stroke="#bdccc1"/>' +
      label(16,214,phases[phase][0],21,color,'start',750) +
      label(phase==='center'?126:85,213,phases[phase][1],14,colors.sub,'start',620)+'</g>';
  }
  function legacyArt(id, phase, amount) {
    const unsupported = phase === 'up' || phase === 'down';
    const angle = phase==='grip' ? -15*(1-amount) : (phase === 'left' ? -14 : phase === 'right' ? 14 : 0)*amount;
    // Portrait top is toward the course. The physical keys therefore run down the right side.
    const portrait = (x,z,h=0) => [f(220+z*.79-h*.36), f(95-x*.62-h*.29)];
    const grip = (x,z) => [220 + x*.88, 101+z*.8];
    const guide = phase === 'left' || phase === 'right'
      ? arrow(phase === 'left' ? 124 : 316,77,115,colors.down) : '';
    return trim() + label(220,18,'挂绳孔朝赛道',13,colors.sub) +
      '<g transform="rotate('+angle+' 220 102)">' + hands(grip,false,true) + device(id,portrait,false,phase==='item'?amount:0) + hands(grip,true,true) + '</g>' +
      guide + (phase==='item' ? '<g transform="translate('+f(8*(1-amount))+' 0)"><path d="M309 95h-34l8-5m-8 5 8 5" fill="none" stroke="#ad582b" stroke-width="3" stroke-linecap="round"/></g>'+label(343,100,'最下方键',14,colors.sub) : '') + label(220,183,'竖握 · 三键在右侧',13,colors.sub) +
      '<path d="M14 192h412" stroke="#bdccc1"/>' +
      label(16,219,unsupported ? '此手柄只采集中位、左倾和右倾' :
        phase === 'center' ? '竖向放平，屏幕朝上' : phase === 'left' ? '向左倾斜手柄' : '向右倾斜手柄',16,colors.ink,'start',730);
  }
  function render(phase = 'center', dual = true, amount = 1, compact = false) {
    if (!Object.hasOwn(phases,phase)) phase = 'center';
    const id = 'pose-guide-' + (++nextId) + '-';
    const desc = dual ? phases[phase][1] + '。双手横向分握左右短端，屏幕朝玩家，USB-C 在上，底部长边三键朝地面。' : '旧版单轴手柄竖持，挂绳孔朝赛道，三键在右侧，仅采集中位和左右倾斜。';
    const height=compact?(dual?181:190):236;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 '+height+'" width="440" height="'+height+'" role="img" aria-labelledby="'+id+'title '+id+'desc" style="display:block;width:100%;height:auto;border-radius:10px;font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;">' +
      '<title id="'+id+'title">'+(dual ? '竖起手柄 · '+phases[phase][0] : '旧版单轴手柄 · 竖握')+'</title><desc id="'+id+'desc">'+desc+'</desc><defs>' +
      '<linearGradient id="'+id+'bg" x2=".9" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f4f4e8"/><stop offset="1" stop-color="#dfece0"/></linearGradient>' +
      '<linearGradient id="'+id+'case" x2=".75" y2="1"><stop stop-color="#aab4a8"/><stop offset=".23" stop-color="#819390"/><stop offset=".68" stop-color="#546a6d"/><stop offset="1" stop-color="#708382"/></linearGradient>' +
      '<linearGradient id="'+id+'lcd" x2=".9" y2="1"><stop stop-color="#56888a"/><stop offset="1" stop-color="#174753"/></linearGradient></defs>' +
      '<rect width="100%" height="100%" rx="10" fill="url(#'+id+'bg)"/>'+(dual ? dualArt(id,phase,amount) : legacyArt(id,phase,amount))+'</svg>';
  }
  // Blend just the moving SVG coordinates. Text, outlines, gradients and the LCD
  // remain part of the same accessible diagram across a complete playback cycle.
  function illustration(host,phase,dual){
    if(dual && window.MotionLessons){
      const draw=MotionLessons.mount(host,phase,phases[phase][1]);
      return t=>draw(phase==="center"?1:t);
    }
    const rest=document.createElement('template');
    rest.innerHTML=render(phase,dual,0,true);
    host.innerHTML=render(phase,dual,1,true);
    const start=rest.content.querySelectorAll('*'),end=host.querySelectorAll('*'),updates=[];
    const number=/-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi;
    for(let i=0;i<end.length;i++)for(const attr of ['transform','d','cx','cy']){
      const from=start[i].getAttribute(attr),to=end[i].getAttribute(attr);
      if(!to||!from||from===to)continue;
      const base=from.match(number).map(Number),goal=to.match(number).map(Number);
      const parts=to.split(number),node=end[i];
      updates.push(t=>{
        let value=parts[0];
        for(let j=0;j<goal.length;j++)value+=f(base[j]+(goal[j]-base[j])*t)+parts[j+1];
        node.setAttribute(attr,value);
      });
    }
    let previous=1;
    return t=>{
      if(t===previous)return;
      for(const update of updates)update(t);
      previous=t;
    };
  }
  window.PoseGuide = Object.freeze({render,illustration});
})();
