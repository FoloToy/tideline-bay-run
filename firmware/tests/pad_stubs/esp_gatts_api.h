#pragma once
#include <stdbool.h>
#include <stdint.h>
typedef uint8_t esp_gatt_if_t;
typedef enum {
    ESP_GATTS_REG_EVT, ESP_GATTS_CREAT_ATTR_TAB_EVT, ESP_GATTS_START_EVT,
    ESP_GATTS_CONNECT_EVT, ESP_GATTS_DISCONNECT_EVT, ESP_GATTS_WRITE_EVT
} esp_gatts_cb_event_t;
enum {
    ESP_GATT_IF_NONE=255, ESP_GATT_OK=0, ESP_GATT_AUTO_RSP=1,
    ESP_GATT_UUID_PRI_SERVICE=0x2800, ESP_GATT_UUID_CHAR_DECLARE=0x2803,
    ESP_GATT_UUID_CHAR_CLIENT_CONFIG=0x2902, ESP_GATT_CHAR_PROP_BIT_WRITE=8,
    ESP_GATT_CHAR_PROP_BIT_NOTIFY=16, ESP_GATT_PERM_READ=1,
    ESP_GATT_PERM_READ_ENCRYPTED=2, ESP_GATT_PERM_WRITE_ENCRYPTED=4
};
typedef struct {
    struct { uint8_t auto_rsp; } control;
    struct { uint16_t uuid_length; uint8_t *uuid; uint16_t perm, max_length, length; uint8_t *value; } attr;
} esp_gatts_attr_db_t;
typedef union {
    struct { uint16_t app_id; int status; } reg;
    struct { int status; uint16_t num_handle; uint16_t *handles; } add_attr_tab;
    struct { int status; } start;
    struct { uint16_t conn_id; } connect;
    struct { bool is_prep; uint16_t conn_id,handle,len; uint8_t *value; } write;
} esp_ble_gatts_cb_param_t;
void esp_ble_gatts_create_attr_tab(const esp_gatts_attr_db_t *,esp_gatt_if_t,unsigned,unsigned);
void esp_ble_gatts_start_service(uint16_t);
void esp_ble_gatts_send_indicate(esp_gatt_if_t,uint16_t,uint16_t,uint16_t,uint8_t *,bool);
