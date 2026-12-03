---
title: 'Ray Tracer: C++ to WebAssembly'
date: 2026-10-05
tags: ["C++", "WebAssembly"]
summary: "Progressive path tracer in C++ with diffuse, metal and glass materials and depth of field, compiled to WebAssembly with Emscripten."
showtoc: false
draft: false
hideAuthor: true
demo:
  dir: raytracer
  build: make web OUT={out}
  source: [rt.cpp, rt.h, main.cpp, index.html, Makefile]
---

The image refines in the browser. Each pass adds one sample to every pixel.

 - Wrote a **path tracer** in C++ with no dependencies: Lambertian, metal (with fuzz) and glass (Schlick reflectance) materials, a thin-lens camera with depth of field, and gamma correction.
 - Compiled the same code to **WebAssembly** with Emscripten. The renderer traces a few rows per call, so the page paints progress at a steady frame rate instead of freezing.
 - Kept a native build (`make dev`) that writes a PPM image, with AddressSanitizer and UBSan on.
