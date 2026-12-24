/* Each field is one 18-byte UTF-8 GATT text line rendered with GB2312 Chinese font. */
(function(root){
  'use strict';
  const menuKeys='中选 下确认';
  const labels={drill:'挥拍练习',skipDrill:'跳过练习',finishDrill:'完成练习',test:'测试挥拍',finishTest:'完成测试',play:'开始比赛',next:'下一手柄',
    home:'返回主页',connect:'配对手柄',resume:'继续比赛',restart:'重新开始',again:'再来一局'};
  function frame(m){
    const who='P'+(m.id+1),title=who+' 潮汐羽球',score=m.score||'0 : 0';
    const action=labels[m.action]||(m.state==="over"?labels.again:m.state==="pause"?labels.resume:labels.play);
    switch(m.state){
      case 'bridge':return [who+' 已配对','iPad 球场','等待网页'];
      case 'idle':return [who+' 已配对',m.ready?'准备就绪':'先别挥，稍等','下键设置'];
      case 'pair':return [who+' 已配对','配对 P'+(m.next+1),'请在网页选择'];
      case 'ready':return [who+' 已就绪',action,menuKeys];
      case 'test':return [who+' 挥拍测试','挥拍 '+Math.min(99999,m.hits||0),'下键完成'];
      case 'drill':return [who+' 挥拍练习',m.step||'',m.done?'上选 下确认':'现在挥拍'];
      case 'reserve':return [who+' 已配对','等待比赛','等待上场'];
      case 'pause':return [who+' 暂停',score,'下:'+action];
      case 'over':return [who+(m.won?' 你赢了':' 你输了'),score,'下:'+action];
      case 'point':return [who+(m.won?' 你得分':' 对手得分'),score,{net:'触网失误',out:'球出界',in:'界内得分'}[m.reason]];
      case 'net':return [title,score,'击球下网'];
      case 'serve':return [title,score,m.me?'轻挥发球':m.teammate?'队友发球':'等待对手发球'];
      default:return [title,score,m.outgoing?'对手接球':m.canHit?'现在挥拍':m.me?'准备接球':'队友接球'];
    }
  }
  root.CourtLCD=frame;
  if(typeof module!=='undefined')module.exports=frame;
})(globalThis);
