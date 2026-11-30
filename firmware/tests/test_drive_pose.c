#include <assert.h>
#include "../main/drive_pose.h"

static const float still[] = {0, 0, 0};
static const float flat[] = {0, 0, -1};
static const float impact[] = {0, 0, -2};

/* Generate an exact screen attitude then apply the inverse board mounting map. */
static void sample_at(drive_pose_t *s, uint32_t ms, float roll, float pitch) {
    const float rad=0.017453292519943295f;
    float y=-cosf(roll*rad)*sinf(pitch*rad);
    float x=-sinf(roll*rad), z=cosf(roll*rad)*cosf(pitch*rad);
    const float a[]={y,x,-z};
    assert(drive_pose_sample(s,ms,a,still));
}

int main(void) {
    drive_pose_t s={0};
    const float bad[]={NAN,0,0};
    assert(!drive_pose_sample(&s,0,impact,still));
    assert(!drive_pose_sample(&s,20,bad,still));
    assert(!drive_pose_sample(&s,30,flat,bad));
    assert(!s.initialized);
    assert(drive_pose_sample(&s,40,flat,still));
    assert(fabsf(s.roll)<.001f && fabsf(s.pitch)<.001f);

    /* Collinear and coupled static axes, both signs and screen facing obliquely away. */
    uint32_t ms=40;
    for(int r=-75;r<=75;r+=25)
        for(int p=-165;p<=165;p+=15){
            sample_at(&s,ms+=140,r,p);
            assert(fabsf(s.roll-r)<.002f && fabsf(s.pitch-p)<.002f);
        }

    /* When the accelerator is unusable, the gyro continues to steer a held bank. */
    sample_at(&s,ms+=140,0,0);
    const float right_turn[]={90,0,0};
    for(unsigned i=0;i<25;i++) assert(drive_pose_sample(&s,ms+=20,impact,right_turn));
    assert(fabsf(s.roll-45.0f)<.01f && fabsf(s.pitch)<.01f);
    for(unsigned i=0;i<90;i++) assert(drive_pose_sample(&s,ms+=20,flat,still));
    assert(fabsf(s.roll)<.05f);

    /* A screen held upright also turns as a wheel about its screen-normal axis. */
    sample_at(&s,ms+=140,0,-90);
    const float clockwise[]={0,0,90};
    for(unsigned i=0;i<20;i++) assert(drive_pose_sample(&s,ms+=20,impact,clockwise));
    assert(fabsf(s.roll-36.0f)<.01f && fabsf(s.pitch+90.0f)<.01f);

    /* Fore/aft motion goes in the same direction under gyro and acceleration. */
    sample_at(&s,ms+=140,0,0);
    const float push_forward[]={0,-90,0};
    for(unsigned i=0;i<25;i++) assert(drive_pose_sample(&s,ms+=20,impact,push_forward));
    assert(fabsf(s.pitch-45.0f)<.01f && fabsf(s.roll)<.01f);

    /* A dropped frame can recover by elapsed time, a long outage must re-anchor. */
    sample_at(&s,ms+=140,0,25);
    assert(!drive_pose_sample(&s,ms+=140,impact,still));
    sample_at(&s,ms+=20,-15,-20);
    assert(fabsf(s.roll+15)<.002f && fabsf(s.pitch+20)<.002f);
    for(unsigned i=0;i<110;i++) sample_at(&s,ms+=20,20,35);
    assert(fabsf(s.roll-20)<.02f && fabsf(s.pitch-35)<.02f);
    sample_at(&s,UINT32_MAX-9,0,0);
    assert(drive_pose_sample(&s,10,impact,push_forward));
    assert(fabsf(s.pitch-1.8f)<.002f);

    /* At a gravity singularity keep a finite, steady pitch output. */
    sample_at(&s,200,90,45);
    assert(isfinite(s.roll) && isfinite(s.pitch));
    /* Screen pose matches DriveTuning.horizontalPose() on the page (reference values from Node). */
    const float ref[][4]={{90,0,0,0},{70,90,20,0},{66,-90,-24,0},{70,0,0,20},{70,180,0,-20},
                          {30,45,50.7685f,37.7612f},{89,30,0,0}};
    for (unsigned i=0;i<sizeof(ref)/sizeof(ref[0]);i++) {
        float r=99,p=99;
        assert(drive_pose_screen(ref[i][0],ref[i][1],&r,&p));
        assert(fabsf(r-ref[i][2])<0.01f && fabsf(p-ref[i][3])<0.01f);
    }
    float r=0,p=0;
    assert(!drive_pose_screen(95,10,&r,&p));      /* outside the wire range */
    assert(!drive_pose_screen(-60,0,&r,&p));      /* keys up: USB-C edge below horizontal */
    assert(!drive_pose_screen(NAN,0,&r,&p));
    return 0;
}
