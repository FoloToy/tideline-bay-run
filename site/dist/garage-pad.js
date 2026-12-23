/* Top and middle keys browse a draft build. The bottom key fits the selected part, as in the pad's own menu. */
window.GaragePad=class GaragePad {
  constructor({root,config,lists,builds,show,commit,start,sync}){
    Object.assign(this,{root,config,lists,builds,show,commit,start,sync});
    this.sections=[['model','车型','车型'],['paint','车漆','车漆'],['kit','配件','配件'],['go','发车','发车']];
    this.index=0;this.draft=null;this.notice='';
    const nav=root.querySelector('nav');
    this.sections.forEach(([,name],i)=>{
      const b=document.createElement('button');b.type='button';b.textContent=name;
      b.onclick=()=>{this.cancel();this.index=i;this.confirm();};nav.append(b);
    });
    this.draw();
  }
  get section(){return this.sections[this.index];}
  draw(){
    const [key,title]=this.section;
    const root=this.root;
    const name=this.draft?this.lists[key].find(o=>o.id===this.draft[key]).name:'';
    root.dataset.mode=this.draft?'edit':'browse';root.dataset.section=key;
    Array.from(root.querySelectorAll('nav button')).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===this.index)));
    root.querySelector('output').textContent=this.draft?title+' · '+name:key==='go'?'准备发车':this.notice||'上键、中键选项目';
    root.querySelector('small').textContent=this.draft?'上键、中键预览 · 下键确认':key==='go'?'按下键开始比赛':'下键进入';
  }
  turn(delta){
    this.notice='';
    const [key]=this.section;
    if(this.draft){
      const options=this.lists[key],index=options.findIndex(v=>v.id===this.draft[key]);
      const value=options[(index+delta+options.length)%options.length].id;
      this.draft[key]=value;
      if(key==='model')Object.assign(this.draft,{paint:this.builds[value].paint,kit:this.builds[value].kit});
      this.show(this.draft,key==='model'?'front':key==='kit'&&value==='wing'?'rear':undefined);
    }else this.index=(this.index+delta+this.sections.length)%this.sections.length;
    this.draw();this.sync();
  }
  confirm(){
    const [key]=this.section;
    if(key==='go'){this.start();return;}
    if(this.draft){
      const chosen=this.lists[key].find(v=>v.id===this.draft[key]).name;
      Object.assign(this.config,this.draft);this.draft=null;
      this.commit();this.index=(this.index+1)%this.sections.length;
      this.notice='已选 '+chosen;
    }else{
      const {model,paint,kit}=this.config;
      this.draft={model,paint,kit};this.notice='';
    }
    this.draw();this.sync();
  }
  cancel(){
    if(this.draft){this.draft=null;this.show(this.config);}
    this.notice='';this.draw();
  }
  lcd(){
    const [key,,title]=this.section;
    if(!this.draft)return ['海湾车库',title,key==='go'?'下键发车':'下键进入'];
    const i=this.lists[key].findIndex(o=>o.id===this.draft[key]);
    const item=this.lists[key][i];
    const label=(item&&item.name)||this.draft[key];
    return ['车库 · '+title,(i+1)+'/'+this.lists[key].length+' '+label,'下键确认'];
  }
};
