# Look and motion sheet

Measurements of the earlier prototype (see [PROVENANCE.md](PROVENANCE.md)). The goal is to look and move the same. Images: `reference/` and `reference/detail/`. Metres, radians and ticks (60 per second). Sizes are width x height x depth. "Forward" is toward the player.

## Light and camera
- Camera: field of view 1.01, near 0.03, height 1.65.
- Fog: linear, start 8, end 24, RGB (0.09, 0.24, 0.36). Clear colour (0.29, 0.57, 0.78).
- Sky light: direction (0.2, 1, 0.4), colour (0.49, 0.72, 1), intensity 1.32, ground colour (0.28, 0.32, 0.39). This cold fill is what keeps wood brown and clothes readable.
- One lantern light per wall at (2.36, 2.34, 5.75): colour (1, 0.52, 0.18), range 5, intensity 1.45.
- No specular on any material.

## Zombie
Root at the feet. Chest joint at y 0.79. Hips at x ±0.163, y 0.795; knees 0.36 below. Shoulders at x ±0.39, y 0.57 from the chest; elbows 0.35 below. Scale: walker 1, runner 0.93 (width 0.82), brute 1.16 (chest 1.12 wider, shoulder pads).

| Part | Size | Colour |
|---|---|---|
| Torso, in the kind's cloth | 0.65 x 0.73 x 0.39 | `#427477` / `#bf5638` / `#796095` |
| Head | 0.46 x 0.47 x 0.43 | `#94bc9a` |
| Jaw, moves | 0.37 x 0.13 x 0.36 | `#6a9379` |
| Mouth, teeth | 0.29 x 0.09 x 0.02, two teeth 0.055 x 0.05 | `#241e28`, `#e2d6b9` |
| Hair cap and five uneven tufts | 0.48 x 0.13 x 0.45 | `#192635` |
| Nose, ears | 0.075 x 0.084 x 0.06, 0.065 x 0.14 x 0.09 | `#618976`, `#729583` |
| Brow plates, tilted 0.17 inwards | 0.186 x 0.12 x 0.04 | `#172226` |
| Eyes, emissive, tilted 0.17 | 0.109 x 0.055 x 0.02 | `#ff6b29` |
| Belt, ragged hem of five strips | 0.68 x 0.115 x 0.425 | `#28242a`, `#25353e` |
| Lapels, two pockets with flaps | 0.255 x 0.13, 0.13 x 0.146 | `#25353e`, `#364b51`, `#947553` |
| Diagonal strap (-0.67) and buckle | 0.093 x 0.74 x 0.046 | `#694732`, `#c09958` |
| Upper arm, in cloth | 0.2 x 0.39 x 0.24 | kind |
| Forearm, hand, wrist wrap | 0.144 x 0.34, 0.166 x 0.145, 0.17 x 0.065 | `#80a98a`, `#719b7d`, `#443235` |
| Three fingers of uneven length | 0.04 x 0.12 x 0.07 | `#96b895` |
| Thigh, shin, knee patch | 0.25 x 0.4 x 0.31, 0.204 x 0.37 x 0.24 | `#323946`, `#253042`, `#25353e` |
| Boot with a strap | 0.23 x 0.144 x 0.38 | `#211e25`, `#574639` |
| Brute shoulder pad | 0.28 x 0.27 x 0.42 | `#573e59` |
| Contact shadow, only inside | disc, radius 0.57, alpha 0.54 | `#0a0910` |

### Motion
- **Walk:** phase = tick x 0.112 x speed + id. Hips swing 0.58 in opposition, scaled 1 / 1.34 / 0.72 for walker / runner / brute. The knee bends up to 0.54 on the way back. The body bobs 0.026.
- **Arms** are held forward at about 1.08 and swing 0.34 (runner 0.77). Elbows 0.28 ± 0.23.
- **Chest:** leans 0.09 (runner 0.28), twists 0.15 with the step, sways 0.085 at half speed. The head counter-turns and wobbles 0.1. The jaw opens 0.034.
- **Boards:** in the last half of the interval the body rises and the hands reach the board that will break, then strike: arms +0.86 and a further 0.82 arc, chest -0.18.
- **Climb, 78 ticks:** up in the first 31 %, down in the last 24 %. The chest folds forward 0.87, hips tuck 1.14, knees 1.38, and the body lifts to the sill.
- **Hit:** 13 ticks, eased out: chest back 0.28, head 0.28, arms -0.48.
- **Death:** 25 ticks, accelerating: the chest rolls 1.39 sideways, legs split 1.25, the body sinks 0.63. It cannot be hit meanwhile.

## Weapon
Parented to the camera at (0.153, -0.128, 0.367), turned -0.19 in yaw. Overall about 0.09 wide, 0.2 high, 0.3 long.
- Dark frame `#17212e`, slide `#3f5265` with a lighter top `#8997a1`, gold band near the muzzle `#fda43f` with three dark slanted stripes per side, gold line on each side, four dark slanted vents per side.
- Two dark rear sights with cyan dots, one cyan front sight, a cyan screen 0.047 x 0.019 at the back with a gold line above it. Cyan `#6afaff`, emissive.
- Gloved hand on the grip: glove `#293440`, three knuckles `#54606a`, brown strap `#785335`.
- **Arc Rifle:** front block `#377e93`, dark crest and tall cyan side fins. **Breaker:** front block `#ab5938` and wide, low orange fins.
- **Recoil:** 10 ticks, eased out: back 0.032, up 0.013, pitch 0.13.
- **Flash:** 4 ticks, a core and four rays that open outwards. Orange `#ffbc52`, cyan `#73ffff`, red-orange `#ff773a`.
- **Reload and repair:** down 0.16, pitch 0.48, roll -0.5. Reload is one smooth dip.

## Windows
- A broken board falls 2.95 and comes in 1.2 over 32 ticks, spinning. Glass: 14 shards over 36 ticks.
- Repair preview: the translucent board `#ffe2a3`, alpha 0.5, slides from 0.6 below into place as progress grows.
- Gold box: 0.62 cube `#ffa43c`, emissive, two dark straps, bobbing 0.09 and turning slowly. Inside the cabin at x -1.65, y 1.38, z 4, so the boards never hide it.
- Glass: alpha 0.065, with pairs of slanted light streaks near both top corners.

## Cabin
Wall-local coordinates: x to the right, y up, z towards the wall, wall plane at z 7. Colours are before lighting.
- **Wall planks:** 16 rows, 0.35 high with a 0.01 gap, full width, no vertical joints. Colours picked at random from `#855137`, `#986343`, `#764831`, `#945c40`, `#82553f`. This reddish brown is what the v2 is missing: its walls read yellow.
- **Floor:** planks 0.35 wide running one way through the whole room, in the repeating order `#71513e`, `#523f39`, `#664b39`, `#564239`. No short offset planks. Not grey.
- **Plank shading:** soft grain along the board, a few round knots, darker thin joints, darker towards the posts and under the top beam.
- **Posts:** 0.28 x 5.4 x 0.34 at x ±1.6 approx. (beside the window), ±3.1, ±5.8, ±6.74, `#49302a`, with a thin light edge `#88634d` and metal bands `#343236` at y 0.32 and 4.47.
- **Horizontal beams:** y 0.15, 3.86 and 4.95, 0.3 high, `#56382c`. Diagonal braces `#684536`.
- **Window header and sill:** 3.6 x 0.18 x 0.68, `#9b6544`, with a light front strip 3.63 x 0.04 `#c99667`.
- **Letter sign:** 0.72 x 0.83 at y 3.65, `#242326`, brass frame `#c68c4a`, letter `#ffce82` made of 3 x 5 blocks.
- **Crates:** three cubes of 0.98, two below and one on top, at x 4.05 and 5.07, y 0.51 and 1.51, z 6. Body `#604432`, frame 0.1 wide and one diagonal `#986843`. They must look like closed cubes, not loose planks.
- **Door:** at x -4.45, 2.52 x 3.2, planks `#896048` and `#774934`, iron `#282a2e`, crossed boards `#9c663d`.
- **Map:** at (-2.25, 2.14), frame 1.11 x 1.34 `#392622`, parchment `#b69d6d`, red trail `#8b3023`.
- **Lantern:** at (2.36, 2.34, 6.2), glowing body 0.28 x 0.54 `#ffb940`, dark frame `#332422`. Flags `#b24522` and `#487578`.
- **Light on the wood:** multiply each colour by (0.42, 0.47, 0.62) plus (1.65, 0.84, 0.29) x G, plus (0.22, 0.53, 0.87) / (1 + m²). G = 1 / (0.42 + 0.45 d²), with d the distance to (2.36, 2.34, 6.12) and m the distance to (0, 2.3, 6.6). Then add (0.25, 0.092, 0.008) x G². The lantern flickers about 3 %.
- **Moonlight on the floor:** wide blue stripes, colour added (0.09, 0.22, 0.38), about 2.3 to 3.2 wide, fading out between 3.3 and 5.3 from the wall, crossed by soft darker bars.
- **Sky:** from `#3d87ba` at the horizon to `#091836` high up, with a glowing moon at (-1.35, 4.28), radius 0.64. Pale blue mist at the bottom, two dark fir masses at the sides.

## Weapon parts
Position (x, y, z) and size, in the weapon's own space; z grows towards the muzzle, the player sees the back.

| Part | Position | Size | Colour |
|---|---|---|---|
| Frame | 0, -0.021, 0.06 | 0.075 x 0.052 x 0.196 | dark |
| Slide | 0, 0.012, 0.074 | 0.082 x 0.053 x 0.234 | shell |
| Slide top | 0, 0.038, 0.065 | 0.048 x 0.009 x 0.21 | light |
| Back plate | 0, 0.015, -0.045 | 0.074 x 0.05 x 0.017 | dark |
| Back screen | 0, 0.009, -0.054 | 0.047 x 0.019 x 0.005 | cyan |
| Back plate sides | ±0.03, 0.013, -0.056 | 0.012 x 0.042 x 0.006 | shell |
| Gold line over screen | 0, 0.029, -0.055 | 0.032 x 0.004 x 0.004 | gold |
| Rear sights, with cyan dots | ±0.028, 0.046, -0.028 | 0.016 x 0.019 x 0.029 | dark |
| Front sight | 0, 0.05, 0.165 | 0.01 x 0.018 x 0.017 | cyan |
| Muzzle band | 0, 0.015, 0.154 | 0.085 x 0.06 x 0.053 | gold |
| Side line | ±0.042, 0.017, 0.077 | 0.005 x 0.009 x 0.084 | gold |
| Side vents, four | ±0.042, 0.012, -0.026 to 0.016 | 0.006 x 0.036 x 0.007 | dark |
| Grip, pitched -0.37 | 0.018, -0.124, -0.081 | 0.105 x 0.103 x 0.233 | `#263743` |
| Strap, pitched -0.37 | 0.006, -0.106, -0.029 | 0.108 x 0.11 x 0.046 | `#785335` |
| Glove | 0, -0.069, 0.019 | 0.082 x 0.081 x 0.114 | `#293440` |
| Upgrade block | 0, 0, 0.24 | 0.095 x 0.09 x 0.17 | per weapon |
| Upgrade fins | ±0.052, 0.026, 0.221 | 0.014 x 0.064 x 0.155 | per weapon |
| Arc Rifle crest | 0, 0.052, 0.216 | 0.038 x 0.023 x 0.159 | dark |

Breaker fins are 2.5 times wider and 0.6 times as tall.
