#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "pad_protocol.h"

/* Local grip state for PAD_SRC_* widgets. */
enum { WIDGET_LOCAL_NONE, WIDGET_LOCAL_BAD_GRIP, WIDGET_LOCAL_OK };

/* Enter (count > 0) or leave (NULL or count 0) the page-described widget screen.
 * Entering applies the layout's display rotation; leaving restores portrait. */
void widget_ui_layout(const pad_layout_t *layout, bool race);
bool widget_ui_active(void);
/* The three text fields (0x10-0x12) become the header while widgets are shown. */
void widget_ui_header(const char *title, const char *value, const char *hint);
/* Call every control-loop iteration; only changed widgets touch LVGL. */
void widget_ui_tick(const int16_t values[PAD_VALUE_SLOTS], float roll, float pitch, int local, uint8_t held);
