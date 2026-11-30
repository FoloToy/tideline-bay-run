#include <assert.h>
#include "pad_protocol.h"

int main(void) {
    uint8_t claim[]={1,1,1,1};
    assert(pad_claim_mode(claim,4)==PAD_RACE && pad_claim_mode(claim,3)==PAD_COURT);
    assert(pad_claim_mode(claim,2)==-1);
    claim[3]=2;
    assert(pad_claim_mode(claim,4)==PAD_RACE_AXES);
    assert(pad_claim_mode(claim,3)==PAD_COURT);
    claim[3]=0;
    assert(pad_claim_mode(claim,4)==-1);
    assert(pad_status_flags(true,false,false,PAD_COURT)==(1|8|32|64));
    assert(pad_status_flags(false,true,false,PAD_RACE)==(2|8|16|32|64));
    assert(pad_status_flags(true,true,true,PAD_RACE_AXES)==127);
    uint8_t packet[7]={0};
    const uint8_t legacy[]={4,0x2e,0xfb,4,1};
    const uint8_t dual[]={5,0x2e,0xfb,0x50,0x46,4,1};
    assert(pad_drive_encode(packet,PAD_RACE,-1234,18000,4,true)==sizeof(legacy));
    assert(memcmp(packet,legacy,sizeof(legacy))==0);
    assert(pad_drive_encode(packet,PAD_RACE_AXES,-1234,18000,4,true)==sizeof(dual));
    assert(memcmp(packet,dual,sizeof(dual))==0);
    assert(pad_drive_encode(packet,PAD_RACE_AXES,9000,-18000,2,false)==7);
    assert(packet[1]==0x28 && packet[2]==0x23 && packet[3]==0xb0 && packet[4]==0xb9);
    assert(packet[5]==2 && packet[6]==0);
    assert(pad_drive_encode(packet,PAD_COURT,0,0,7,true)==0);
    claim[3]=255; assert(pad_claim_mode(claim,4)==-1);
    claim[2]=0; assert(pad_claim_mode(claim,3)==-1);
    pad_screen_writer_t w = {0};
    pad_screen_t published = {0};
    uint8_t title[] = {PAD_TITLE, 255, 'P', '1'};
    uint8_t value[] = {PAD_VALUE, 255, '2', ':', '1'};
    uint8_t hint[20] = {PAD_HINT, 255};
    memcpy(hint + 2, "等待对手发球", 18);
    assert(!pad_screen_write(&w, value, sizeof(value), &published));
    assert(!pad_screen_write(&w, title, sizeof(title), &published));
    assert(!pad_screen_write(&w, hint, sizeof(hint), &published));
    assert(!pad_screen_write(&w, value, sizeof(value), &published));
    assert(!pad_screen_write(&w, value, sizeof(value), &published));
    assert(published.line[0][0] == 0);
    assert(pad_screen_write(&w, hint, sizeof(hint), &published));
    assert(strcmp(published.line[2], "等待对手发球") == 0);
    assert(!pad_screen_write(&w, hint, sizeof(hint), &published));
    title[1] = 0;
    assert(!pad_screen_write(&w, title, 2, &published));
    assert(!pad_screen_write(&w, value, sizeof(value), &published));
    value[1] = 0;
    assert(!pad_screen_write(&w, value, sizeof(value), &published));
    assert(!pad_screen_write(&w, hint, 1, &published));
    assert(!pad_screen_write(&w, hint, 21, &published));
    assert(!pad_screen_write(&w, hint, sizeof(hint), &published));
    assert(strcmp(published.line[0], "P1") == 0);
    hint[1] = 0;
    assert(pad_screen_write(&w, hint, 2, &published));
    assert(!published.line[0][0] && !published.line[2][0]);
        /* Widget layout: complete revisions only, labels bounded, values little endian. */
    {
        pad_layout_writer_t lw={0}; pad_layout_t out={0};
        const uint8_t bar[]={PAD_WIDGET,7,0,PAD_W_BAR,3,100,'S','T','E','E','R'};
        const uint8_t keys[]={PAD_WIDGET,7,1,PAD_W_KEYS,0,0,'I','|','R','|','L'};
        const uint8_t commit[]={PAD_LAYOUT,7,2,1};
        assert(pad_layout_write(&lw,bar,sizeof(bar),&out)==1);
        assert(pad_layout_write(&lw,commit,sizeof(commit),&out)==0);           /* widget 1 missing */
        assert(pad_layout_write(&lw,keys,sizeof(keys),&out)==1);
        assert(pad_layout_write(&lw,commit,sizeof(commit),&out)==2);
        assert(out.count==2 && out.rotation==1 && out.revision==7);
        assert(out.widget[0].type==PAD_W_BAR && out.widget[0].src==3 && out.widget[0].range==100);
        assert(strcmp(out.widget[0].label,"STEER")==0 && strcmp(out.widget[1].label,"I|R|L")==0);
        assert(pad_layout_write(&lw,commit,sizeof(commit),&out)==0);           /* already published */
        const uint8_t other[]={PAD_WIDGET,8,0,PAD_W_TEXT,0,0,'A'};
        const uint8_t stale[]={PAD_LAYOUT,7,1,0};
        assert(pad_layout_write(&lw,bar,sizeof(bar),&out)==1);
        assert(pad_layout_write(&lw,other,sizeof(other),&out)==1);             /* new rev drops rev 7 */
        assert(pad_layout_write(&lw,stale,sizeof(stale),&out)==0);
        const uint8_t bad_idx[]={PAD_WIDGET,8,6,PAD_W_TEXT,0,0};
        const uint8_t bad_type[]={PAD_WIDGET,8,0,PAD_W_TYPES,0,0};
        const uint8_t bad_src[]={PAD_WIDGET,8,0,PAD_W_BAR,9,0};
        const uint8_t bad_rot[]={PAD_LAYOUT,8,1,4};
        uint8_t long_label[21]={PAD_WIDGET,8,0,PAD_W_TEXT,0,0};
        assert(!pad_layout_write(&lw,bad_idx,sizeof(bad_idx),&out));
        assert(!pad_layout_write(&lw,bad_type,sizeof(bad_type),&out));
        assert(!pad_layout_write(&lw,bad_src,sizeof(bad_src),&out));
        assert(!pad_layout_write(&lw,bad_rot,sizeof(bad_rot),&out));
        assert(!pad_layout_write(&lw,long_label,sizeof(long_label),&out));
        const uint8_t local[]={PAD_WIDGET,9,0,PAD_W_GUARD,PAD_SRC_ROLL,60,'K','E','Y','S'};
        assert(pad_layout_write(&lw,local,sizeof(local),&out)==1);
        const uint8_t off[]={PAD_LAYOUT,42,0,0};
        assert(pad_layout_write(&lw,off,sizeof(off),&out)==2 && out.count==0 && out.rotation==0);
        int16_t v[PAD_VALUE_SLOTS]={0};
        const uint8_t values[]={PAD_VALUES,0x2e,0xfb,0x10,0x00};
        assert(pad_values_write(values,sizeof(values),v) && v[0]==-1234 && v[1]==16 && v[2]==0);
        assert(!pad_values_write(values,4,v));
        uint8_t too_many[19]={PAD_VALUES};
        assert(!pad_values_write(too_many,sizeof(too_many),v));
    }
    return 0;
}
