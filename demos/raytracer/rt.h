#pragma once

#include <cstdint>

// Progressive renderer: every pass adds one sample to every pixel, so the
// image sharpens over time. rt_step traces a few rows at a time, so the
// browser can paint between calls without freezing.
extern "C" {
void rt_init(int width, int height, unsigned seed);
int rt_step(int rows);
uint8_t *rt_pixels();
int rt_samples();
}
