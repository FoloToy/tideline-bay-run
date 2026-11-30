/* Drive the real service callbacks, replacing only the ESP transport and clock. */
#include <assert.h>
#include <string.h>
#include "../main/gamepad.h"

enum { IFACE=3, CONNECTION=9, INPUT=102, SUBSCRIBE=103, CONTROL=105 };
static uint8_t last[8];
static uint16_t length;
static unsigned sent;
static uint32_t ms;

int64_t esp_timer_get_time(void) { return (int64_t)ms*1000; }
void esp_ble_gatts_create_attr_tab(const esp_gatts_attr_db_t *attrs,esp_gatt_if_t iface,
                                   unsigned count,unsigned instance) {
    assert(iface==IFACE && count==6 && instance==0);
    assert(attrs[2].attr.max_length>=7);
    assert(attrs[2].attr.perm==ESP_GATT_PERM_READ_ENCRYPTED);
}
void esp_ble_gatts_start_service(uint16_t handle) { assert(handle==100); }
void esp_ble_gatts_send_indicate(esp_gatt_if_t iface,uint16_t conn,uint16_t handle,
                                 uint16_t bytes,uint8_t *data,bool confirm) {
    assert(iface==IFACE && conn==CONNECTION && handle==INPUT && !confirm && bytes<=sizeof(last));
    memcpy(last,data,bytes);length=bytes;sent++;
}
static void event(esp_gatts_cb_event_t e,esp_ble_gatts_cb_param_t p) {
    assert(gamepad_gatts(e,IFACE,&p));
}
static void write_value(unsigned handle,uint8_t *data,unsigned size) {
    esp_ble_gatts_cb_param_t p={.write={.conn_id=CONNECTION,.handle=handle,.len=size,.value=data}};
    event(ESP_GATTS_WRITE_EVT,p);
}
static void expect_tick(unsigned slot,int mode,int flags) {
    unsigned before=sent;
    int actual=-1;
    assert(gamepad_tick(ms,true,true,false,&actual)==slot && actual==mode);
    if(slot){
        uint8_t expected[]={1,1,(uint8_t)slot,(uint8_t)flags};
        assert(sent==before+1 && length==sizeof(expected) && !memcmp(last,expected,sizeof(expected)));
    }else assert(sent==before);
}
int main(void) {
    uint16_t handles[]={100,101,102,103,104,105};
    uint8_t cccd[]={1,0},claim[]={1,1,1,2};
    event(ESP_GATTS_REG_EVT,(esp_ble_gatts_cb_param_t){.reg={.app_id=PAD_GATT_APP,.status=ESP_GATT_OK}});
    event(ESP_GATTS_CREAT_ATTR_TAB_EVT,(esp_ble_gatts_cb_param_t){.add_attr_tab={.num_handle=6,.handles=handles}});
    event(ESP_GATTS_START_EVT,(esp_ble_gatts_cb_param_t){.start={.status=ESP_GATT_OK}});
    assert(gamepad_service_ready());
    event(ESP_GATTS_CONNECT_EVT,(esp_ble_gatts_cb_param_t){.connect={.conn_id=CONNECTION}});
    write_value(CONTROL,claim,4);
    expect_tick(0,PAD_COURT,0);
    write_value(SUBSCRIBE,cccd,2);
    write_value(CONTROL,claim,3);
    expect_tick(1,PAD_COURT,43|PAD_CAP_WIDGETS);
    gamepad_button(2);
    assert(length==2 && last[0]==3 && last[1]==2);

    write_value(CONTROL,claim,4);
    expect_tick(1,PAD_RACE_AXES,59|PAD_CAP_WIDGETS);
    gamepad_drive(PAD_RACE_AXES,-12.34f,45.67f,2,true);
    const uint8_t dual[]={5,0x2e,0xfb,0xd7,0x11,2,1};
    assert(length==7 && !memcmp(last,dual,7));
    unsigned before=sent;
    gamepad_drive(PAD_RACE,0,0,0,true);
    gamepad_shot(300,0);
    assert(sent==before);

    claim[3]=1;write_value(CONTROL,claim,4);
    expect_tick(1,PAD_RACE,59|PAD_CAP_WIDGETS);
    gamepad_drive(PAD_RACE,-12.34f,45.67f,2,true);
    const uint8_t single[]={4,0x2e,0xfb,2,1};
    assert(length==5 && !memcmp(last,single,5));
    claim[2]=2;write_value(CONTROL,claim,3);
    expect_tick(2,PAD_COURT,43|PAD_CAP_WIDGETS);
    before=sent;gamepad_drive(PAD_RACE_AXES,0,0,0,false);
    assert(sent==before);
    gamepad_shot(256,0);
    const uint8_t shot[]={2,0,1,127};
    assert(length==4 && !memcmp(last,shot,4));
    ms=15001;
    expect_tick(0,PAD_COURT,0);
    write_value(CONTROL,claim,3);expect_tick(2,PAD_COURT,43|PAD_CAP_WIDGETS);
    /* Widget screen: layout and values arrive with the claim; a disconnect clears them. */
    pad_layout_t layout={0}; int16_t values[PAD_VALUE_SLOTS]={0};
    assert(gamepad_widgets(&layout,values)==0);
    uint8_t keys[]={PAD_WIDGET,3,0,PAD_W_KEYS,0,0,'A','|','B','|','C'},commit[]={PAD_LAYOUT,3,1,1};
    uint8_t speed[]={PAD_VALUES,200,0};
    write_value(CONTROL,keys,sizeof(keys));write_value(CONTROL,commit,sizeof(commit));write_value(CONTROL,speed,sizeof(speed));
    assert(gamepad_widgets(&layout,values)==(GAMEPAD_LAYOUT_CHANGED|GAMEPAD_VALUES_CHANGED));
    assert(layout.count==1 && layout.rotation==1 && layout.widget[0].type==PAD_W_KEYS && values[0]==200);
    assert(gamepad_widgets(&layout,values)==0);
    event(ESP_GATTS_DISCONNECT_EVT,(esp_ble_gatts_cb_param_t){0});
    expect_tick(0,PAD_COURT,0);
    assert(gamepad_widgets(&layout,values)==GAMEPAD_LAYOUT_CHANGED && layout.count==0);
    return 0;
}
