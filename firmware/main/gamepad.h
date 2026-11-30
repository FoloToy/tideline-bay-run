#pragma once
#include "esp_gatts_api.h"
#include "pad_protocol.h"
#define PAD_GATT_APP 0x0543
extern const uint8_t gamepad_service_uuid[16];
bool gamepad_gatts(esp_gatts_cb_event_t ev, esp_gatt_if_t iface, esp_ble_gatts_cb_param_t *p);
bool gamepad_service_ready(void);
unsigned gamepad_tick(uint32_t now, bool imu, bool calibrated, bool capturing, int *mode);
void gamepad_drive(int mode, float roll, float pitch, uint8_t keys, bool valid);
bool gamepad_screen(pad_screen_t *out, bool force);
void gamepad_shot(float speed, float aim);
void gamepad_button(unsigned key);
enum { GAMEPAD_LAYOUT_CHANGED = 1, GAMEPAD_VALUES_CHANGED = 2 };
/* Latest widget layout and page values since the previous call. */
unsigned gamepad_widgets(pad_layout_t *layout, int16_t values[PAD_VALUE_SLOTS]);
