/* Replays the exact bytes a web page wrote to the pad through the real firmware code. */
#include "passport_ui.h"
#include "passport_content.h"
#include "lvgl.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static unsigned char pixels[240*320*3];static uint16_t buffer[240*20];
static void flush(lv_display_t *d,const lv_area_t *a,uint8_t *p){
 int w=lv_display_get_horizontal_resolution(d);
 for(int y=a->y1;y<=a->y2;y++)for(int x=a->x1;x<=a->x2;x++){
  unsigned v=(unsigned)p[0]|(unsigned)p[1]<<8;p+=2;unsigned i=(unsigned)(y*w+x)*3;
  pixels[i]=(v>>11)*255/31;pixels[i+1]=((v>>5)&63)*255/63;pixels[i+2]=(v&31)*255/31;}
 lv_display_flush_ready(d);
}
int main(int argc,char **argv){
 const char *dir=argv[1];bool en=argc>2&&!strcmp(argv[2],"en");
 lv_init();lv_display_t *d=lv_display_create(240,320);
 lv_display_set_color_format(d,LV_COLOR_FORMAT_RGB565);lv_display_set_buffers(d,buffer,NULL,sizeof buffer,LV_DISPLAY_RENDER_MODE_PARTIAL);
 lv_display_set_flush_cb(d,flush);p_ui_init();
 p_model_t m;p_init(&m,0,0,(uint16_t)p_answer_count,0);m.lang=en?P_LANG_EN:P_LANG_ZH;m.standard_hw=false;m.sensor=P_SENSOR_READY;m.page=P_PAD_PLAY;m.pad_calibrated=true;
 strcpy(m.pad.name,"Passport-DFA2");m.pad.linked=true;
 p_pad_session_t s={0};char line[512];uint32_t now=1000;
 while(fgets(line,sizeof line,stdin)){
  char *arg=line+2;arg[strcspn(arg,"\r\n")]=0;
  if(line[0]=='T')now=1000+(uint32_t)atol(arg);
  else if(line[0]=='K'){int k=atoi(arg);for(int i=0;i<3;i++)m.pressed[i]=k>>i&1;}
  else if(line[0]=='W'){
   uint8_t b[64];size_t n=0;for(char *p=arg;p[0]&&p[1]&&n<64;p+=2){unsigned v;sscanf(p,"%2x",&v);b[n++]=(uint8_t)v;}
   if(p_pad_write(&s,b,n,now))m.revision++;
  }else if(line[0]=='S'){
   m.pad.slot=s.slot;m.pad.mode=s.mode;m.pad.timed_hz=s.timed_hz;m.pad.has_screen=s.has_screen;m.pad.screen=s.screen;m.pad.layout=s.layout;memcpy(m.pad.values,s.values,sizeof s.values);
   m.revision++;p_ui_render(&m,86,false,now,true);lv_refr_now(d);
   char path[1024];snprintf(path,sizeof path,"%s/%s.ppm",dir,arg);FILE *f=fopen(path,"wb");if(!f)return 2;
   fprintf(f,"P6\n%ld %ld\n255\n",(long)lv_display_get_horizontal_resolution(d),(long)lv_display_get_vertical_resolution(d));
   fwrite(pixels,1,sizeof pixels,f);fclose(f);
  }
 }
 return 0;
}
