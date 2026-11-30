/* Page-described widget screen. The page chooses widgets, labels, sources and the
 * display rotation; this file owns geometry, colours and drawing, so a new game
 * can reuse the panel without a firmware update. */
#include "widget_ui.h"
#include "bsp_display.h"
#include "lvgl.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

LV_FONT_DECLARE(pad_font);

#define MARGIN 18
#define HEADER_H 100
#define KEYS_H 38
#define BAR_H 10
#define GUARD_ON_TICKS 15   /* ~300 ms at the 50 Hz control loop */
#define GUARD_OFF_TICKS 10

static const uint32_t ink = 0xffffff, coral = 0xffba81, mint = 0xa6e4c7, track_bg = 0x274a57;
/* Physical keys left to right in the racing grip (keys on the bottom edge): BSP_OK, BSP_DOWN, BSP_UP. */
static const uint8_t key_bits[3] = {4, 2, 1};

static bool active;
static pad_layout_t current;
static lv_obj_t *root, *title, *value, *hint, *guard;
static lv_obj_t *track[PAD_WIDGET_MAX], *fill[PAD_WIDGET_MAX], *number[PAD_WIDGET_MAX];
static lv_obj_t *cell[3];
static int32_t shown[PAD_WIDGET_MAX];
static int32_t track_w[PAD_WIDGET_MAX];
static uint8_t shown_keys;
static int guard_widget, guard_count;
static bool guard_shown;

static lv_obj_t *box(lv_obj_t *parent, int32_t x, int32_t y, int32_t w, int32_t h, uint32_t color, int32_t radius) {
    lv_obj_t *o = lv_obj_create(parent);
    lv_obj_remove_style_all(o);
    lv_obj_remove_flag(o, LV_OBJ_FLAG_SCROLLABLE | LV_OBJ_FLAG_CLICKABLE);
    lv_obj_set_pos(o, x, y); lv_obj_set_size(o, w, h);
    lv_obj_set_style_bg_color(o, lv_color_hex(color), 0);
    lv_obj_set_style_bg_opa(o, LV_OPA_COVER, 0);
    lv_obj_set_style_radius(o, radius, 0);
    return o;
}

static lv_obj_t *text(lv_obj_t *parent, int32_t x, int32_t y, int32_t w, const char *s,
                      uint32_t color, const lv_font_t *font) {
    lv_obj_t *o = lv_label_create(parent);
    lv_label_set_long_mode(o, LV_LABEL_LONG_MODE_CLIP);
    lv_obj_set_width(o, w);
    lv_obj_set_pos(o, x, y);
    lv_obj_set_style_text_color(o, lv_color_hex(color), 0);
    lv_obj_set_style_text_font(o, font, 0);
    lv_label_set_text(o, s);
    return o;
}

static bool numeric(const char *s) {
    return s[0] && strlen(s) <= 9 && strspn(s, "0123456789 :.-/") == strlen(s);
}

static void destroy(void) {
    if (root) lv_obj_delete(root);
    root = title = value = hint = guard = NULL;
    memset(track, 0, sizeof(track)); memset(fill, 0, sizeof(fill)); memset(number, 0, sizeof(number));
    memset(cell, 0, sizeof(cell));
}

static void build(bool race) {
    lv_display_t *disp = lv_display_get_default();
    const int32_t w = lv_display_get_horizontal_resolution(disp), h = lv_display_get_vertical_resolution(disp);
    root = box(lv_screen_active(), 0, 0, w, h, race ? 0x102436 : 0x113b37, 0);
    title = text(root, MARGIN, 14, w - 2 * MARGIN, "", coral, &pad_font);
    value = text(root, MARGIN, 34, w - 2 * MARGIN, "", ink, &lv_font_montserrat_36);
    hint = text(root, MARGIN, 76, w - 2 * MARGIN, "", mint, &pad_font);

    int rows = 0, keys = -1;
    guard_widget = -1;
    for (int i = 0; i < current.count; i++) {
        const uint8_t t = current.widget[i].type;
        if (t == PAD_W_KEYS) keys = i;
        else if (t == PAD_W_GUARD) guard_widget = i;
        else rows++;
    }
    const int32_t bottom = h - (keys >= 0 ? KEYS_H + 16 : 12);
    const int32_t row_h = rows ? LV_MIN(36, (bottom - HEADER_H) / rows) : 0;
    const int32_t caption_w = 64, content_x = MARGIN + caption_w + 8, content_w = w - MARGIN - content_x;
    int row = 0;
    for (int i = 0; i < current.count; i++) {
        const pad_widget_t *wd = &current.widget[i];
        shown[i] = INT32_MIN;
        if (wd->type == PAD_W_KEYS || wd->type == PAD_W_GUARD) continue;
        const int32_t y = HEADER_H + row * row_h;
        row++;
        if (wd->type == PAD_W_TEXT) {
            text(root, MARGIN, y + 4, w - 2 * MARGIN, wd->label, wd->range ? ink : mint,
                 wd->range ? &lv_font_montserrat_20 : &pad_font);
            continue;
        }
        text(root, MARGIN, y + (row_h - 16) / 2, caption_w, wd->label, mint, &lv_font_montserrat_14);
        if (wd->type == PAD_W_NUMBER) {
            number[i] = text(root, content_x, y + (row_h - 22) / 2, content_w, "", ink, &lv_font_montserrat_20);
        } else {
            const int32_t ty = y + (row_h - BAR_H) / 2;
            track[i] = box(root, content_x, ty, content_w, BAR_H, track_bg, BAR_H / 2);
            track_w[i] = content_w;
            if (wd->type == PAD_W_BAR) box(track[i], content_w / 2 - 1, 0, 2, BAR_H, 0x8fb3ad, 0);
            fill[i] = box(track[i], 0, 0, 0, BAR_H, 0xff8a5f, BAR_H / 2);
        }
    }
    if (keys >= 0) {
        /* Three cells over the three physical keys, labelled "left|middle|right". */
        char labels[PAD_LABEL_MAX + 1];
        snprintf(labels, sizeof(labels), "%s", current.widget[keys].label);
        const char *part[3] = {labels, NULL, NULL};
        char *rest = labels;
        for (int k = 1; k < 3 && rest; k++) {
            char *bar = strchr(rest, '|');
            if (bar) { *bar = '\0'; part[k] = rest = bar + 1; } else rest = NULL;
        }
        const int32_t gap = 6, cw = (w - 2 * MARGIN - 2 * gap) / 3;
        for (int k = 0; k < 3; k++) {
            cell[k] = box(root, MARGIN + k * (cw + gap), h - KEYS_H - 10, cw, KEYS_H, 0x1d3a47, 6);
            lv_obj_set_style_border_color(cell[k], lv_color_hex(0x4f7273), 0);
            lv_obj_set_style_border_width(cell[k], 1, 0);
            lv_obj_t *l = text(cell[k], 0, (KEYS_H - 18) / 2, cw, part[k] ? part[k] : "", ink, &pad_font);
            lv_obj_set_style_text_align(l, LV_TEXT_ALIGN_CENTER, 0);
        }
        shown_keys = 0xff;
    }
    if (guard_widget >= 0) {
        guard = box(root, MARGIN - 6, HEADER_H - 6, w - 2 * (MARGIN - 6), 64, 0xff704d, 10);
        lv_obj_t *l = text(guard, 0, 20, w - 2 * (MARGIN - 6), current.widget[guard_widget].label, 0x182522,
                           &lv_font_montserrat_20);
        lv_obj_set_style_text_align(l, LV_TEXT_ALIGN_CENTER, 0);
        lv_obj_add_flag(guard, LV_OBJ_FLAG_HIDDEN);
        guard_shown = false; guard_count = 0;
    }
}

void widget_ui_layout(const pad_layout_t *layout, bool race) {
    const bool want = layout && layout->count;
    if (!want && !active) return;
    if (!bsp_lvgl_lock(500)) return;
    lv_display_t *disp = lv_display_get_default();
    destroy();
    if (want) {
        current = *layout;
        if (lv_display_get_rotation(disp) != (lv_display_rotation_t)current.rotation)
            lv_display_set_rotation(disp, (lv_display_rotation_t)current.rotation);
        build(race);
    } else {
        memset(&current, 0, sizeof(current));
        if (lv_display_get_rotation(disp) != LV_DISPLAY_ROTATION_0)
            lv_display_set_rotation(disp, LV_DISPLAY_ROTATION_0);
    }
    active = want;
    bsp_lvgl_unlock();
}

bool widget_ui_active(void) { return active; }

void widget_ui_header(const char *t, const char *v, const char *h) {
    if (!active || !bsp_lvgl_lock(100)) return;
    lv_label_set_text(title, t);
    lv_obj_set_style_text_font(value, numeric(v) ? &lv_font_montserrat_36 : &pad_font, 0);
    lv_label_set_text(value, v);
    lv_label_set_text(hint, h);
    bsp_lvgl_unlock();
}

static bool read_source(uint8_t src, const int16_t values[PAD_VALUE_SLOTS], float roll, float pitch,
                        int local, float *out) {
    if (src < PAD_VALUE_SLOTS) { *out = values[src]; return true; }
    if (local != WIDGET_LOCAL_OK) return false;
    *out = src == PAD_SRC_ROLL ? roll : pitch;
    return true;
}

void widget_ui_tick(const int16_t values[PAD_VALUE_SLOTS], float roll, float pitch, int local, uint8_t held) {
    if (!active) return;
    /* Decide the guard before taking the lock, so the debounce runs every tick. */
    bool guard_wanted = guard_shown;
    if (guard_widget >= 0) {
        const pad_widget_t *g = &current.widget[guard_widget];
        float v = 0;
        bool bad = g->src >= PAD_VALUE_SLOTS && local == WIDGET_LOCAL_BAD_GRIP;
        if (!bad && read_source(g->src, values, roll, pitch, local, &v)) bad = fabsf(v) > (g->range ? g->range : 60);
        guard_count = bad == guard_shown ? 0 : guard_count + 1;
        if (guard_count >= (bad ? GUARD_ON_TICKS : GUARD_OFF_TICKS)) { guard_wanted = bad; guard_count = 0; }
    }
    if (!bsp_lvgl_lock(10)) return;
    for (int i = 0; i < current.count; i++) {
        const pad_widget_t *wd = &current.widget[i];
        float v = 0;
        const bool known = read_source(wd->src, values, roll, pitch, local, &v);
        if (wd->type == PAD_W_NUMBER && number[i]) {
            const int32_t n = known ? (int32_t)lroundf(v) : INT32_MIN;
            if (n != shown[i]) {
                shown[i] = n;
                if (known) lv_label_set_text_fmt(number[i], "%ld", (long)n);
                else lv_label_set_text(number[i], "--");
            }
        } else if ((wd->type == PAD_W_BAR || wd->type == PAD_W_METER) && fill[i]) {
            const float range = wd->range ? wd->range : 100;
            float f = known ? v / range : 0;
            int32_t x, width;
            if (wd->type == PAD_W_BAR) {
                f = fmaxf(-1, fminf(1, f));
                const int32_t half = track_w[i] / 2, px = (int32_t)lroundf(f * half);
                x = px < 0 ? half + px : half; width = px < 0 ? -px : px;
            } else {
                f = fmaxf(0, fminf(1, f));
                x = 0; width = (int32_t)lroundf(f * track_w[i]);
            }
            const int32_t key = x * 1000 + width;
            if (key != shown[i]) { shown[i] = key; lv_obj_set_x(fill[i], x); lv_obj_set_width(fill[i], width); }
        }
    }
    if (cell[0] && held != shown_keys) {
        shown_keys = held;
        for (int k = 0; k < 3; k++)
            lv_obj_set_style_bg_color(cell[k], lv_color_hex(held & key_bits[k] ? 0xff8a5f : 0x1d3a47), 0);
    }
    if (guard && guard_wanted != guard_shown) {
        guard_shown = guard_wanted;
        if (guard_shown) lv_obj_remove_flag(guard, LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(guard, LV_OBJ_FLAG_HIDDEN);
    }
    bsp_lvgl_unlock();
}
