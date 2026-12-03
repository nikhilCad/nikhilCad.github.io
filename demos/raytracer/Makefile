.PHONY: dev web

SRC = main.cpp rt.cpp
OUT ?= build

dev:
	clang-format -i --style='{BasedOnStyle: LLVM, UseTab: Always, IndentWidth: 4, TabWidth: 4, AlignEscapedNewlines: DontAlign}' $(SRC) rt.h && g++ -std=c++20 -O0 -g -fsanitize=address,undefined -fno-omit-frame-pointer $(SRC) -o main && ./main 8 > image.ppm && open image.ppm

# Used by the site's build.py: emits rt.js + rt.wasm + index.html into $(OUT).
web:
	mkdir -p $(OUT)
	em++ -std=c++20 -O3 rt.cpp -o $(OUT)/rt.js \
		-sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH \
		-sEXPORTED_FUNCTIONS=_rt_init,_rt_step,_rt_pixels,_rt_samples \
		-sEXPORTED_RUNTIME_METHODS=HEAPU8
	cp index.html $(OUT)/
