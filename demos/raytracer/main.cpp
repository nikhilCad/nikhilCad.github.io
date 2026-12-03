#include "rt.h"

#include <cstdlib>
#include <iostream>

int main(int argc, char **argv) {
	int width = 640;
	int height = 360;
	int samples = argc > 1 ? std::atoi(argv[1]) : 32;
	unsigned seed = argc > 2 ? unsigned(std::atoi(argv[2])) : 1;

	rt_init(width, height, seed);
	while (rt_step(height) < samples)
		std::clog << "\rsamples " << rt_samples() << '/' << samples
				  << std::flush;
	std::clog << "\rdone" << std::string(20, ' ') << '\n';

	const uint8_t *px = rt_pixels();
	std::cout << "P3\n" << width << ' ' << height << "\n255\n";
	for (int k = 0; k < width * height; k++)
		std::cout << int(px[4 * k]) << ' ' << int(px[4 * k + 1]) << ' '
				  << int(px[4 * k + 2]) << '\n';
}
