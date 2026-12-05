/* Each field is one original 18-byte GATT text line; the 1.4 pad_font includes
   printable ASCII and a small Chinese subset. All action names fit that font. */
(function(root){
  'use strict';
  const menuKeys='L/R PICK  MID OK';
  const labels={drill:'SWING DRILL',skipDrill:'SKIP STEP',finishDrill:'DONE DRILL',test:'TEST SWING',finishTest:'DONE TEST',play:'START MATCH',next:'NEXT PAD',
    home:'HOME',connect:'PAIR PAD',resume:'RESUME',restart:'RESTART',again:'PLAY AGAIN'};
  function frame(m){
    const who='P'+(m.id+1),title=who+' 潮汐羽球',score=m.score||'0 : 0';
    const action=labels[m.action]||(m.state==="over"?labels.again:m.state==="pause"?labels.resume:labels.play);
    switch(m.state){
      case 'bridge':return [who+' 已配对','iPad 球场','等待网页'];
      case 'idle':return [who+' 已配对',m.ready?'准备就绪':'平放手柄','MID: SETUP'];
      case 'pair':return [who+' 已配对','PAIR P'+(m.next+1),'SELECT ON WEB'];
      case 'ready':return [who+' READY',action,menuKeys];
      case 'test':return [who+' SWING TEST','HITS '+Math.min(99999,m.hits||0),'MID: DONE'];
      case 'drill':return [who+' SWING DRILL',m.step||'',m.done?menuKeys:'SWING NOW'];
      case 'reserve':return [who+' 已配对','等待比赛','STANDBY'];
      case 'pause':return [who+' 暂停',score,'MID: '+action];
      case 'over':return [who+(m.won?' 你赢了':' 你输了'),score,'MID: '+action];
      case 'point':return [who+(m.won?' 你得分':' 对手得分'),score,{net:'NET FAULT',out:'SHUTTLE OUT',in:'LANDED IN'}[m.reason]];
      case 'net':return [title,score,'HIT NET'];
      case 'serve':return [title,score,m.me?'轻挥发球':m.teammate?'TEAMMATE SERVES':'等待对手发球'];
      default:return [title,score,m.outgoing?'对手接球':m.canHit?'现在挥拍':m.me?'准备接球':'TEAMMATE RECEIVES'];
    }
  }
  root.CourtLCD=frame;
  if(typeof module!=='undefined')module.exports=frame;
})(globalThis);
