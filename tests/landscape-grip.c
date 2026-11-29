/* Independent upright steering wheel fixture. Build and run with
 * cc -std=c11 tests/landscape-grip.c -lm -o /tmp/passport-wheel-grip
 * BAY_GRIP_FIXTURE=/tmp/passport-wheel-grip node tests/tuning-test.cjs
 * The JS regression consumes the actual 1.5 BLE frames printed by --wire. */
#include <assert.h>
#include <math.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "../firmware/main/drive_pose.h"
#include "../firmware/main/pad_protocol.h"

typedef struct { float x, y, z; } vec;
static const float rad = 0.017453292519943295f;

/* World X points right, Y towards the track, Z up. First turn the wheel
 * clockwise around the axis through the screen; then tip the USB-C top
 * away around the player's horizontal right axis. This is a rigid-body
 * construction independent of the browser's gravity decomposition. */
static float vertical(vec v, float turn, float press) {
    float z = -sinf(turn * rad) * v.x + cosf(turn * rad) * v.z;
    return -sinf(press * rad) * v.y + cosf(press * rad) * z;
}

static void read_wire(float incline, float turn, float pedal, int ticks, uint8_t out[7]) {
    const float press = 90 - incline + pedal;
    /* Board X points to the lanyard, Y to the three buttons, Z into the display. */
    const float g[] = {vertical((vec){1,0,0}, turn, press),
                       vertical((vec){0,0,-1}, turn, press),
                       vertical((vec){0,1,0}, turn, press)};
    drive_pose_t pose = {0};
    const float gyro[] = {.05f,-.04f,.06f};
    for (int t = 1; t <= ticks; t++) {
        /* Include deterministic ADC noise up to 0.005g per axis on jitter rows. */
        const float a[] = {g[0] + (ticks > 1 ? .005f * sinf(.59f*t) : 0),
                           g[1] + (ticks > 1 ? .005f * cosf(.73f*t) : 0),
                           g[2] + (ticks > 1 ? .005f * sinf(.87f*t) : 0)};
        assert(drive_pose_sample(&pose, 20 * t, a, gyro));
    }
    assert(pad_drive_encode(out, PAD_RACE_AXES, (int16_t)lroundf(100*pose.roll),
        (int16_t)lroundf(100*pose.pitch), 0, true) == 7);
    assert(out[0] == 5 && out[5] == 0 && out[6] == 1);
}

static int signed16(const uint8_t *p) {
    return (int16_t)(p[0] | ((uint16_t)p[1] << 8));
}

static void reference(int turn, int pedal, int roll, int pitch) {
    uint8_t out[7];
    read_wire(90, turn, pedal, 1, out);
    assert(signed16(&out[1]) == roll * 100);
    int raw_pitch = signed16(&out[3]);
    assert(raw_pitch == pitch * 100 || (pitch == 180 && raw_pitch == -18000));
}

static void row(int incline, int turn, int pedal, int ticks) {
    uint8_t out[7]; read_wire(incline, turn, pedal, ticks, out);
    printf("%d,%d,%d,%d", incline, turn, pedal, ticks);
    for (size_t i = 0; i < sizeof(out); i++) printf(",%u", out[i]);
    putchar('\n');
}

/* Run one continuing filter through real changes in gravity direction. For
 * Rx(-press) Ry(turn), the body angular velocity consists of steering around
 * the face normal plus tipping around the player's (fixed) horizontal axis. */
static void sweep(int incline) {
    drive_pose_t pose = {0};
    float last_turn = 0, last_pedal = 0;
    for (int frame = 0; frame < 450; frame++) {
        float t = frame * .02f;
        float turn = 24*sinf(2.3f*t), pedal = 20*sinf(1.7f*t);
        float press = 90 - incline + pedal, mid = (turn + last_turn)*.5f*rad;
        float p_rate = (pedal-last_pedal)*50, b_rate = (turn-last_turn)*50;
        const float g[] = {vertical((vec){1,0,0},turn,press) + .003f*sinf(t*17),
                           vertical((vec){0,0,-1},turn,press) + .003f*sinf(t*23),
                           vertical((vec){0,1,0},turn,press) + .003f*cosf(t*19)};
        const float gyro[] = {-p_rate*cosf(mid), p_rate*sinf(mid), b_rate};
        uint8_t out[7];
        assert(drive_pose_sample(&pose,20u * (frame + 1),g,gyro));
        assert(pad_drive_encode(out,PAD_RACE_AXES,(int16_t)lroundf(100*pose.roll),
            (int16_t)lroundf(100*pose.pitch),0,true) == 7);
        printf("%d,%f,%f,%d",incline,turn,pedal,frame);
        for (size_t i = 0; i < sizeof(out); i++) printf(",%u",out[i]);
        putchar('\n');
        last_turn=turn; last_pedal=pedal;
    }
}

int main(int argc, char **argv) {
    reference(0,0,90,0);
    reference(-24,0,66,-90);
    reference(24,0,66,90);
    reference(0,20,70,0);
    reference(0,-20,70,180);
    if (argc == 2 && strcmp(argv[1], "--moving") == 0) {
        sweep(75); sweep(90); sweep(100);
        return 0;
    }
    if (argc < 2 || strcmp(argv[1], "--wire") != 0) {
        puts("Upright, left, right, forward and pull-back: firmware BLE angles passed.");
        return 0;
    }
    for (int incline = 75; incline <= 100; incline++) {
        for (int turn = -30; turn <= 30; turn += 6)
            for (int pedal = -20; pedal <= 20; pedal += 5)
                row(incline, turn, pedal, 1);
        for (int sample = 2; sample < 25; sample++) row(incline, 0, 0, sample);
    }
    return 0;
}
