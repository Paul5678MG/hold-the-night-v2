import type { WeaponId } from './weapons';

type Triple = readonly [number, number, number];
type Finish =
  | 'body'
  | 'slide'
  | 'slideTop'
  | 'grip'
  | 'gold'
  | 'cyan'
  | 'glove'
  | 'knuckle'
  | 'strap'
  | 'arcFront'
  | 'breakerFront'
  | 'orange';
interface Part {
  name: string;
  material: Finish;
  position: Triple;
  size: Triple;
  rotation: Triple;
}

// Camera-local metres. The rear plate faces -Z and the muzzle points along +Z.
export function weaponParts(id: WeaponId): Part[] {
  const parts: Part[] = [];
  function add(
    name: string,
    material: Finish,
    position: Triple,
    size: Triple,
    rotation: Triple = [0, 0, 0],
  ) {
    parts.push({ name, material, position, size, rotation });
  }
  add('frame', 'body', [0, -0.021, 0.06], [0.075, 0.052, 0.196]);
  add('slide', 'slide', [0, 0.012, 0.074], [0.082, 0.053, 0.234]);
  add('top', 'slideTop', [0, 0.038, 0.065], [0.048, 0.009, 0.21]);
  add('plate', 'body', [0, 0.015, -0.045], [0.074, 0.05, 0.017]);
  add('screen', 'cyan', [0, 0.009, -0.054], [0.047, 0.019, 0.005]);
  add('trim', 'gold', [0, 0.029, -0.055], [0.032, 0.004, 0.004]);
  add('sight', 'cyan', [0, 0.05, 0.165], [0.01, 0.018, 0.017]);
  add('band', 'gold', [0, 0.015, 0.154], [0.085, 0.06, 0.053]);
  add('grip', 'grip', [0.018, -0.124, -0.081], [0.105, 0.103, 0.233], [-0.37, 0, 0]);
  add('strap', 'strap', [0.006, -0.106, -0.029], [0.108, 0.11, 0.046], [-0.37, 0, 0]);
  add('glove-palm', 'glove', [0, -0.069, 0.019], [0.082, 0.081, 0.114]);
  for (let i = 0; i < 3; i++)
    add('knuckle-' + i, 'knuckle', [-0.041, -0.048 - i * 0.021, 0.016], [0.017, 0.018, 0.064]);
  const arc = id === 'arc';
  if (id !== 'sentinel')
    add('extension', arc ? 'arcFront' : 'breakerFront', [0, 0, 0.24], [0.095, 0.09, 0.17]);
  if (arc) add('crest', 'body', [0, 0.052, 0.216], [0.038, 0.023, 0.159]);
  for (const s of [-1, 1]) {
    add('edge-' + s, 'slide', [s * 0.03, 0.013, -0.056], [0.012, 0.042, 0.006]);
    add('rear-' + s, 'body', [s * 0.028, 0.046, -0.028], [0.016, 0.019, 0.029]);
    add('dot-' + s, 'cyan', [s * 0.028, 0.045, -0.043], [0.01, 0.01, 0.003]);
    add('line-' + s, 'gold', [s * 0.042, 0.017, 0.077], [0.005, 0.009, 0.084]);
    for (let i = 0; i < 4; i++)
      add(
        'vent-' + s + '-' + i,
        'body',
        [s * 0.042, 0.012, -0.026 + i * 0.014],
        [0.006, 0.036, 0.007],
        [-0.24, 0, 0],
      );
    for (let i = 0; i < 3; i++)
      add(
        'stripe-' + s + '-' + i,
        'body',
        [s * 0.043, 0.015, 0.141 + i * 0.013],
        [0.004, 0.039, 0.006],
        [-0.24, 0, 0],
      );
    if (id !== 'sentinel')
      add(
        'fin-' + s,
        arc ? 'cyan' : 'orange',
        [s * 0.052, 0.026, 0.221],
        [0.014 * (arc ? 1 : 2.5), 0.064 * (arc ? 1 : 0.6), 0.155],
      );
  }
  return parts;
}
