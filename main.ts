// Snowman on His First Beach Job — original procedural illustration.
// Zero dependencies: hand-rolled rasterizer + PNG encoder. Deterministic.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024, H = 1024;
const buf = new Uint8Array(W * H * 3);

type C = [number, number, number];
const hex = (s: string): C => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
function blend(x: number, y: number, c: C, a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (a > 1) a = 1;
  const i = (y * W + x) * 3;
  buf[i] += (c[0] - buf[i]) * a;
  buf[i + 1] += (c[1] - buf[i + 1]) * a;
  buf[i + 2] += (c[2] - buf[i + 2]) * a;
}
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;

// filled shape from a signed-distance-ish function over a bbox; d<0 inside
function shape(x0: number, y0: number, x1: number, y1: number, c: C, alpha: number,
               d: (x: number, y: number) => number) {
  const xa = Math.max(0, Math.floor(x0)), xb = Math.min(W - 1, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0)), yb = Math.min(H - 1, Math.ceil(y1));
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const dist = d(x + 0.5, y + 0.5);
    if (dist < 0.6) blend(x, y, c, alpha * clamp01(0.5 - dist));
  }
}
function circle(cx: number, cy: number, r: number, c: C, a = 1) {
  shape(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, c, a,
    (x, y) => Math.hypot(x - cx, y - cy) - r);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: C, a = 1, rot = 0) {
  const R = Math.max(rx, ry), cs = Math.cos(-rot), sn = Math.sin(-rot);
  shape(cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1, c, a, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cs - dy * sn) / rx, v = (dx * sn + dy * cs) / ry;
    return (Math.hypot(u, v) - 1) * Math.min(rx, ry);
  });
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: C, a = 1) {
  shape(x - 1, y - 1, x + w + 1, y + h + 1, c, a, (px, py) => {
    const qx = Math.abs(px - (x + w / 2)) - (w / 2 - r);
    const qy = Math.abs(py - (y + h / 2)) - (h / 2 - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  });
}
function rect(x: number, y: number, w: number, h: number, c: C, a = 1) { rrect(x, y, w, h, 0.01, c, a); }
function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: C, a = 1) {
  const r = w / 2;
  shape(Math.min(x1, x2) - r - 1, Math.min(y1, y2) - r - 1,
        Math.max(x1, x2) + r + 1, Math.max(y1, y2) + r + 1, c, a,
        (x, y) => segDist(x, y, x1, y1, x2, y2) - r);
}
function poly(pts: [number, number][], c: C, a = 1) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  shape(x0 - 1, y0 - 1, x1 + 1, y1 + 1, c, a, (x, y) => {
    let inside = false, md = 1e9;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      md = Math.min(md, segDist(x, y, xi, yi, xj, yj));
    }
    return inside ? -md : md;
  });
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: C, alpha = 1) {
  const n = Math.max(8, Math.floor(Math.abs(a1 - a0) * r / 6));
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let i = 1; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    const x = cx + r * Math.cos(t), y = cy + r * Math.sin(t);
    line(px, py, x, y, w, c, alpha); px = x; py = y;
  }
}
function drop(x: number, y: number, s: number, c: C, a = 1) {
  poly([[x, y - s * 1.5], [x - s * 0.62, y + s * 0.25], [x + s * 0.62, y + s * 0.25]], c, a);
  circle(x, y + s * 0.28, s * 0.62, c, a);
  circle(x - s * 0.22, y + s * 0.35, s * 0.16, hex("#ffffff"), a * 0.85);
}

// ---------- palette ----------
const SKY1 = hex("#7fd4f2"), SKY2 = hex("#d8f4fd"), SEA = hex("#1fa8c9"), SEA2 = hex("#57c8de");
const SAND = hex("#f7dc9a"), SAND2 = hex("#eec97e"), WHITE = hex("#ffffff");
const SNOW = hex("#ffffff"), SNOWSH = hex("#cfe8f5"), SNOWD = hex("#a9d2ea");
const TEAL = hex("#0e7c86"), CORAL = hex("#ff6b5e"), CORALD = hex("#e04a3e");
const INK = hex("#243447"), BROWN = hex("#7a4a2b"), CARROT = hex("#f5821f");

// ---------- sky ----------
for (let y = 0; y < 560; y++) {
  const t = y / 560;
  const c: C = [SKY1[0] + (SKY2[0] - SKY1[0]) * t, SKY1[1] + (SKY2[1] - SKY1[1]) * t, SKY1[2] + (SKY2[2] - SKY1[2]) * t];
  rect(0, y, W, 1.2, c);
}
// sun, top right, grinning heat
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6 + 0.2;
  line(862 + 92 * Math.cos(a), 138 + 92 * Math.sin(a), 862 + 128 * Math.cos(a), 138 + 128 * Math.sin(a), 13, hex("#ffb52e"));
}
circle(862, 138, 86, hex("#ffd23e"));
circle(862, 138, 72, hex("#ffe066"));
circle(838, 126, 7, INK); circle(888, 126, 7, INK);
arc(862, 140, 30, 0.25, Math.PI - 0.25, 7, INK);
circle(816, 152, 11, hex("#ffb09a"), 0.8); circle(910, 152, 11, hex("#ffb09a"), 0.8);
// (heat is told by sweat drops + puddle; no shimmer marks)
// clouds
function cloud(x: number, y: number, s: number) {
  ellipse(x, y, 74 * s, 30 * s, WHITE, 0.95);
  circle(x - 42 * s, y + 4 * s, 30 * s, WHITE, 0.95);
  circle(x + 8 * s, y - 20 * s, 38 * s, WHITE, 0.95);
  circle(x + 50 * s, y + 2 * s, 28 * s, WHITE, 0.95);
}
cloud(170, 120, 1); cloud(520, 80, 0.75); cloud(660, 190, 0.55);
// seagulls
for (const [gx, gy, gs] of [[330, 190, 1], [420, 140, 0.7], [250, 260, 0.8]] as const) {
  arc(gx - 18 * gs, gy, 19 * gs, Math.PI * 1.08, Math.PI * 1.92, 5, INK, 0.75);
  arc(gx + 18 * gs, gy, 19 * gs, Math.PI * 1.08, Math.PI * 1.92, 5, INK, 0.75);
}

// ---------- sea ----------
rect(0, 430, W, 190, SEA);
rect(0, 430, W, 26, SEA2);
for (let i = 0; i < 26; i++) {
  const wx = (i * 173) % 1000 + 12, wy = 462 + ((i * 67) % 130);
  arc(wx, wy, 26 + (i % 3) * 9, Math.PI * 1.12, Math.PI * 1.88, 5, WHITE, 0.5);
}
// little sailboat
poly([[118, 452], [196, 452], [178, 478], [134, 478]], CORAL);
line(157, 452, 157, 388, 6, BROWN);
poly([[163, 392], [163, 446], [204, 446]], WHITE);
poly([[151, 398], [151, 446], [120, 446]], hex("#ffe3ec"));

// ---------- sand ----------
poly([[0, 596], [1024, 566], [1024, 1024], [0, 1024]], SAND);
// foam edge
for (let i = 0; i < 12; i++) ellipse(46 + i * 88, 592 - i * 2.4, 58, 13, WHITE, 0.9);
ellipse(512, 1010, 620, 90, SAND2, 0.55);
for (let i = 0; i < 90; i++) {
  const sx = (i * 211 + 37) % 1024, sy = 640 + ((i * 149) % 360);
  circle(sx, sy, 2.6, SAND2, 0.8);
}

// ---------- palm, left (curved trunk + drooping fronds) ----------
{
  let px = 6, py = 700;
  for (let i = 1; i <= 10; i++) {
    const t = i / 10, x = 6 + 150 * t * t, y = 700 - 440 * t;
    line(px, py, x, y, 30 - 10 * t, hex("#9a6a42")); px = x; py = y;
  }
  const fronds: [number, number, number, number][] = [
    // endX, endY, control lift, width
    [-30, 330, 90, 17], [30, 210, 80, 17], [150, 150, 60, 17],
    [300, 170, 70, 17], [370, 270, 60, 16], [330, 360, 30, 15],
  ];
  for (const [ex, ey, lift, w] of fronds) {
    let qx = 156, qy = 258;
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      const x = 156 + (ex - 156) * t;
      const y = 258 + (ey - 258) * t - lift * Math.sin(Math.PI * t) + 46 * t * t;
      line(qx, qy, x, y, w * (1 - t * 0.55), hex("#2ea36b")); qx = x; qy = y;
    }
  }
}
circle(140, 282, 17, BROWN); circle(176, 288, 15, BROWN);

// ---------- beach umbrella + chair, left ----------
line(150, 850, 196, 560, 10, hex("#8a5a34"));
for (let i = 0; i < 6; i++) {
  const a0 = Math.PI + i * Math.PI / 6, a1 = Math.PI + (i + 1) * Math.PI / 6;
  poly([[196, 552],
        [196 + 178 * Math.cos(a0), 552 + 118 * Math.sin(a0)],
        [196 + 178 * Math.cos((a0 + a1) / 2), 552 + 132 * Math.sin((a0 + a1) / 2)],
        [196 + 178 * Math.cos(a1), 552 + 118 * Math.sin(a1)]],
       i % 2 ? WHITE : CORAL);
}
circle(196, 540, 11, TEAL);
// deck chair
poly([[66, 906], [196, 906], [236, 838], [206, 824], [160, 884], [84, 884]], TEAL);
for (let i = 0; i < 4; i++) line(92 + i * 30, 888, 176 + i * 14, 838, 9, WHITE, 0.85);
line(84, 906, 66, 950, 9, BROWN); line(212, 906, 232, 950, 9, BROWN);
// towel + bucket
poly([[176, 946], [286, 936], [300, 984], [190, 994]], hex("#ff8fab"));
poly([[188, 958], [288, 950], [294, 968], [196, 976]], WHITE, 0.85);
poly([[96, 952], [150, 952], [142, 1002], [104, 1002]], hex("#ffd23e"));
arc(123, 950, 27, Math.PI, 2 * Math.PI, 6, CORALD);

// ---------- ice-cream cart, right ----------
ellipse(838, 940, 168, 26, hex("#d9b96a"), 0.8); // shadow
// awning poles
line(706, 880, 706, 556, 10, hex("#8a5a34"));
line(966, 880, 966, 556, 10, hex("#8a5a34"));
// striped awning with scalloped edge
for (let i = 0; i < 7; i++) {
  const x = 678 + i * 45;
  poly([[x, 560], [x + 45, 560], [x + 36, 482], [x + 9, 482]], i % 2 ? WHITE : CORAL);
  circle(x + 22, 562, 22, i % 2 ? WHITE : CORAL);
}
rrect(690, 462, 292, 26, 13, TEAL);
// big cone sign-shape on awning (no text): cone + scoops
poly([[812, 392], [862, 392], [837, 462]], hex("#e0a458"));
line(820, 408, 848, 438, 5, hex("#b97c38")); line(854, 408, 826, 438, 5, hex("#b97c38"));
circle(837, 372, 34, hex("#ff8fab")); circle(812, 390, 22, hex("#ff8fab")); circle(862, 390, 22, hex("#ff8fab"));
circle(837, 336, 9, CORALD); // cherry
// cart body
rrect(700, 700, 272, 176, 20, WHITE);
rrect(700, 700, 272, 176, 20, SNOWSH, 0.35);
for (let i = 0; i < 6; i++) rect(716 + i * 44, 742, 22, 134, i % 2 ? hex("#ffe3ec") : hex("#d8f4fd"));
rrect(700, 700, 272, 44, 20, TEAL);
// tubs of flavours on counter
const flavours = ["#ff8fab", "#8be0a4", "#ffd23e", "#b197fc", "#ffa94d"];
flavours.forEach((f, i) => {
  const x = 730 + i * 52;
  circle(x, 676, 25, hex(f));
  circle(x - 8, 664, 8, WHITE, 0.55);
  rrect(x - 27, 688, 54, 18, 6, hex("#c7d3dd"));
});
// menu cones row on cart front (shapes only)
for (let i = 0; i < 3; i++) {
  const x = 772 + i * 64;
  poly([[x - 17, 806], [x + 17, 806], [x, 856]], hex("#e0a458"));
  circle(x, 792, 20, hex(flavours[i * 2 % 5]));
}
// wheels + handle
circle(752, 902, 34, INK); circle(752, 902, 15, hex("#c7d3dd"));
circle(924, 902, 34, INK); circle(924, 902, 15, hex("#c7d3dd"));
line(700, 760, 648, 724, 11, hex("#8a5a34"));
circle(644, 722, 11, CORAL);

// ---------- THE SNOWMAN (hero, centre) ----------
const CX = 452;
ellipse(CX, 948, 238, 40, hex("#d9b96a"), 0.85);           // ground shadow
ellipse(CX, 936, 252, 46, hex("#9fdcf2"), 0.95);           // melt puddle
ellipse(CX - 60, 928, 130, 24, hex("#c9effc"), 0.9);
ellipse(CX + 150, 950, 74, 16, hex("#9fdcf2"), 0.9);
ellipse(CX - 196, 956, 58, 13, hex("#9fdcf2"), 0.85);
// droopy melting body: three sagging spheres
ellipse(CX, 806, 178, 138, SNOW);                            // base
ellipse(CX, 806, 178, 138, SNOWSH, 0.0);
ellipse(CX + 124, 872, 44, 36, SNOWSH, 0.28);                // side shading
ellipse(CX - 108, 742, 52, 44, WHITE, 0.9);                  // highlight
ellipse(CX, 616, 132, 116, SNOW);                            // belly
ellipse(CX + 72, 656, 54, 48, SNOWSH, 0.55);
ellipse(CX - 78, 566, 40, 34, WHITE, 0.9);
circle(CX, 404, 116, SNOW);                                  // head
ellipse(CX + 62, 448, 46, 42, SNOWSH, 0.5);
ellipse(CX - 66, 356, 38, 30, WHITE, 0.95);
// melt drips hanging off chin / belly / base
for (const [dx, dy, s] of [[-58, 512, 15], [30, 522, 19], [86, 498, 12], [-120, 700, 14], [118, 716, 16], [-160, 872, 13], [150, 884, 15]] as const)
  drop(CX + dx, dy, s, hex("#bfe9fa"));
drop(CX - 196, 640, 13, hex("#8fd8f2")); drop(CX + 210, 580, 11, hex("#8fd8f2"));
drop(CX + 176, 760, 12, hex("#8fd8f2")); drop(CX - 168, 470, 10, hex("#8fd8f2"));

// employee cap (teal, coral brim) tilted bravely
poly([[CX - 96, 336], [CX + 96, 322], [CX + 84, 268], [CX - 72, 278]], TEAL);
ellipse(CX + 4, 280, 82, 34, TEAL);
ellipse(CX + 96, 330, 74, 17, CORAL, 1, -0.06);              // brim
circle(CX + 2, 248, 15, CORAL);                              // button
// tiny cone badge on cap (shape only)
poly([[CX - 14, 302], [CX + 14, 302], [CX, 330]], hex("#e0a458"));
circle(CX, 292, 15, hex("#ff8fab"));

// face: brave forced grin, eyes glancing up at the sun
circle(CX - 42, 392, 11, INK); circle(CX + 46, 390, 11, INK);
circle(CX - 38, 386, 4, WHITE); circle(CX + 50, 384, 4, WHITE);
// worried raised brows
line(CX - 66, 362, CX - 22, 350, 9, INK);
line(CX + 24, 348, CX + 68, 360, 9, INK);
// drooping carrot nose
poly([[CX - 6, 408], [CX + 104, 438], [CX - 2, 436]], CARROT);
line(CX + 34, 420, CX + 40, 434, 5, hex("#d96a0d"));
line(CX + 66, 430, CX + 70, 440, 5, hex("#d96a0d"));
drop(CX + 100, 452, 9, hex("#8fd8f2"));                       // drip off nose tip
// gritted-teeth grin
rrect(CX - 58, 452, 116, 40, 19, hex("#7c3f35"));
rrect(CX - 50, 456, 100, 30, 14, WHITE);
for (let i = 1; i < 5; i++) line(CX - 50 + i * 20, 458, CX - 50 + i * 20, 484, 4, hex("#c7d3dd"));
line(CX - 50, 471, CX + 50, 471, 4, hex("#c7d3dd"));
// rosy overheated cheeks
circle(CX - 84, 444, 20, hex("#ffb09a"), 0.85);
circle(CX + 88, 442, 20, hex("#ffb09a"), 0.85);
// sweat drops flying off head
drop(CX - 138, 348, 13, hex("#8fd8f2"));
drop(CX + 142, 330, 11, hex("#8fd8f2"));
drop(CX - 122, 424, 10, hex("#8fd8f2"));

// apron (coral) with pocket + cone badge
poly([[CX - 78, 540], [CX + 78, 540], [CX + 104, 756], [CX - 104, 756]], CORAL);
poly([[CX - 78, 540], [CX + 78, 540], [CX + 84, 600], [CX - 84, 600]], CORALD, 0.55);
line(CX - 70, 544, CX - 52, 500, 12, CORAL);                 // neck straps to neck
line(CX + 70, 544, CX + 52, 500, 12, CORAL);
rrect(CX - 42, 668, 84, 62, 10, WHITE, 0.92);                // pocket
poly([[CX - 15, 690], [CX + 15, 690], [CX, 720]], hex("#e0a458"));
circle(CX, 680, 16, hex("#8be0a4"));
// coal buttons peeking below apron
circle(CX, 792, 10, INK); circle(CX, 840, 10, INK);

// left stick arm: wiping brow / shielding eyes from sun
line(CX - 116, 596, CX - 196, 520, 15, BROWN);
line(CX - 196, 520, CX - 150, 428, 13, BROWN);
line(CX - 150, 428, CX - 186, 398, 9, BROWN);
line(CX - 150, 428, CX - 128, 392, 9, BROWN);
line(CX - 150, 428, CX - 104, 406, 9, BROWN);
// right stick arm: proudly handing a big cone toward viewer/cart
line(CX + 116, 600, CX + 212, 540, 15, BROWN);
line(CX + 212, 540, CX + 238, 478, 9, BROWN);
line(CX + 212, 540, CX + 252, 516, 9, BROWN);
// the hero cone in hand: triple scoop, melting drip
const HX = CX + 226, HY = 470;
poly([[HX - 34, HY], [HX + 34, HY], [HX, HY + 104]], hex("#e0a458"));
line(HX - 22, HY + 22, HX + 14, HY + 66, 6, hex("#b97c38"));
line(HX + 22, HY + 22, HX - 14, HY + 66, 6, hex("#b97c38"));
circle(HX, HY - 26, 44, hex("#ff8fab"));
circle(HX - 34, HY - 6, 26, hex("#ff8fab"));
circle(HX + 34, HY - 6, 26, hex("#ff8fab"));
circle(HX, HY - 78, 34, hex("#8be0a4"));
circle(HX, HY - 122, 25, hex("#ffd23e"));
circle(HX, HY - 152, 10, CORALD);
circle(HX - 14, HY - 92, 9, WHITE, 0.6);
drop(HX + 40, HY + 26, 11, hex("#ff8fab"));                  // scoop drip
drop(HX - 38, HY + 40, 9, hex("#8be0a4"));
// twig fingers gripping the cone
line(HX - 30, HY + 58, HX + 6, HY + 44, 9, BROWN);
line(HX - 24, HY + 76, HX + 10, HY + 62, 9, BROWN);

// ---------- foreground details ----------
// crab, bottom right of puddle
ellipse(726, 990, 34, 22, CORALD);
circle(712, 966, 7, INK); circle(740, 966, 7, INK);
circle(684, 972, 16, CORALD); circle(768, 972, 16, CORALD);
for (let i = 0; i < 3; i++) {
  line(700, 1000, 672, 1014 + i * 2, 7, CORALD);
  line(752, 1000, 780, 1014 + i * 2, 7, CORALD);
}
// starfish + shells
function star(x: number, y: number, r: number, c: C) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
  }
  poly(pts, c);
}
star(150, 1010 - 640 + 640, 0.001, SAND); // no-op keep deterministic shape order
star(118, 700, 26, hex("#ffa94d"));
star(972, 636, 18, hex("#ff8fab"));
ellipse(300, 1010, 24, 15, hex("#ffe3ec")); arc(300, 1014, 16, Math.PI, 2 * Math.PI, 4, hex("#ff8fab"));
ellipse(640, 1006, 20, 13, WHITE); arc(640, 1010, 13, Math.PI, 2 * Math.PI, 4, hex("#c7d3dd"));

// ---------- PNG encode (hand-written, deterministic) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
const raw = new Uint8Array(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const ro = y * (1 + W * 3);
  raw[ro] = 1; // Sub filter
  for (let x = 0; x < W * 3; x++) {
    const v = buf[y * W * 3 + x];
    const left = x >= 3 ? buf[y * W * 3 + x - 3] : 0;
    raw[ro + 1 + x] = (v - left) & 0xff;
  }
}
const ihdr = new Uint8Array(13);
const dv = new DataView(ihdr.buffer);
dv.setUint32(0, W); dv.setUint32(4, H);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes -> ${join(outDir, "entry.png")}`);
