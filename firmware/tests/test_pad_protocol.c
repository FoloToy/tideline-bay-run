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
    assert(pad_status_flags(true,false,false,PAD_COURT)==(1|8|32));
    assert(pad_status_flags(false,true,false,PAD_RACE)==(2|8|16|32));
    assert(pad_status_flags(true,true,true,PAD_RACE_AXES)==63);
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
    return 0;
}
