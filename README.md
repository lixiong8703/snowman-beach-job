# Snowman on His First Beach Job

[![make.fun](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10.svg)](https://make.fun/c/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10)
[![rank](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10/lixiong8703/snowman-beach-job/rank.svg)](https://make.fun/c/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10)
[![reward](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10/lixiong8703/snowman-beach-job/reward.svg)](https://make.fun/c/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10)

An original 1024×1024 picture: a snowman on his first day as a beach
ice-cream seller, in employee cap and apron, handing out a triple-scoop
cone with a brave gritted-teeth grin while melting into a puddle under a
smiling sun. No text, no logos, no known characters.

## Run

```sh
node main.ts   # writes $MAKEFUN_OUTPUT_DIR/entry.png (default /output/entry.png)
```

Zero dependencies: `main.ts` is a hand-rolled deterministic rasterizer
(signed-distance shapes with anti-aliasing) plus a hand-written PNG
encoder. Two runs produce byte-identical output (166,715 bytes).

## Design

See [DESIGN.md](DESIGN.md).
