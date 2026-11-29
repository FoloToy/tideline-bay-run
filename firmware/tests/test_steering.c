#include <assert.h>
#include "../main/steering.h"

int main(void) {
    steering_t wheel={0};
    float flat[3]={0,0,-1};
    steering_sample(&wheel,100,flat,0);
    assert(wheel.initialized && fabsf(wheel.angle)<0.01f);
    float right[3]={0,-.5f,-.8660254f}, left[3]={0,.5f,-.8660254f};
    for(unsigned ms=120;ms<=1120;ms+=20)steering_sample(&wheel,ms,right,0);
    assert(fabsf(wheel.angle-30)<.1f);
    for(unsigned ms=1140;ms<=2340;ms+=20)steering_sample(&wheel,ms,left,0);
    assert(fabsf(wheel.angle+30)<.1f);
    float inertial[3]={0,0,-2};
    float before=wheel.angle;
    steering_sample(&wheel,2360,inertial,100);
    assert(fabsf(wheel.angle-before-2)<.001f);
    steering_sample(&wheel,2800,flat,0);
    assert(fabsf(wheel.angle)<.01f);
    return 0;
}
