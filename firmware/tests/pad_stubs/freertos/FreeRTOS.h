#pragma once
#include <assert.h>
typedef int portMUX_TYPE;
#define portMUX_INITIALIZER_UNLOCKED 0
static inline void portENTER_CRITICAL(portMUX_TYPE *lock) { assert(*lock==0); *lock=1; }
static inline void portEXIT_CRITICAL(portMUX_TYPE *lock) { assert(*lock==1); *lock=0; }
