import { UI } from '../config';
import { el, setClass, setHidden, setText } from './dom';
import type { HudFlash, HudView } from './hudModel';

export interface HudScreen {
  readonly root: HTMLElement;
  show(): void;
  hide(): void;
  update(view: HudView): void;
  flash(kind: HudFlash): void;
}

const FLASH_MS: Record<HudFlash, number> = {
  hit: UI.hud.hitFlashMs,
  head: UI.hud.headFlashMs,
  kill: UI.hud.killFlashMs,
  damage: UI.hud.damageFlashMs,
};

function chip(className: string, id: string): HTMLElement {
  const node = el('div', `chip ${className}`);
  node.id = id;
  return node;
}

export function createHud(): HudScreen {
  const root = el('section', 'screen hud');
  root.id = 'hud';

  const wave = chip('wave', 'hud-wave');
  const clock = chip('clock', 'hud-clock');
  const score = chip('score', 'hud-score');
  const warnings = el('div', 'warnings');
  warnings.id = 'hud-warnings';
  const warningNodes = Array.from({ length: UI.hud.maxWarnings }, () => {
    const node = el('div', 'chip warning label');
    node.hidden = true;
    warnings.append(node);
    return node;
  });

  const crosshair = el('div', 'crosshair');
  crosshair.id = 'hud-crosshair';
  crosshair.append(el('i', 'bar horizontal'), el('i', 'bar vertical'));
  const arrow = el('div', 'danger-arrow', '▲');
  arrow.id = 'hud-arrow';
  arrow.hidden = true;
  crosshair.append(arrow);

  const help = el('div', 'help label');
  help.id = 'hud-help';
  help.hidden = true;

  const hp = chip('hp', 'hud-hp');
  const cards = el('div', 'cards');
  const cardNodes = Array.from({ length: 4 }, () => {
    const node = el('div', 'card label');
    cards.append(node);
    return node;
  });
  const weapon = chip('weapon label', 'hud-weapon');
  const ammo = chip('ammo', 'hud-ammo');
  const ammoCount = el('span', 'ammo-count');
  ammoCount.id = 'hud-ammo-count';
  const ammoWarning = el('span', 'ammo-warning label');
  ammoWarning.id = 'hud-ammo-warning';
  const ammoBar = el('span', 'ammo-bar');
  ammoBar.id = 'hud-ammo-bar';
  const ammoFill = el('i', 'ammo-fill');
  ammoBar.append(ammoFill);
  ammo.append(ammoCount, ammoWarning, ammoBar);
  const damage = el('div', 'damage-flash');

  root.append(damage, wave, clock, score, warnings, crosshair, help, hp, cards, ammo, weapon);

  const timers = new Map<'crosshair' | 'damage', number>();
  const flashFor = (
    slot: 'crosshair' | 'damage',
    apply: () => void,
    clear: () => void,
    ms: number,
  ) => {
    const running = timers.get(slot);
    if (running !== undefined) window.clearTimeout(running);
    apply();
    timers.set(
      slot,
      window.setTimeout(() => {
        clear();
        timers.delete(slot);
      }, ms),
    );
  };

  let lastArrow = '';

  return {
    root,
    show: () => setHidden(root, false),
    hide: () => {
      setHidden(root, true);
      delete crosshair.dataset['flash'];
      setClass(damage, 'on', false);
    },
    flash: (kind) => {
      if (kind === 'damage') {
        flashFor(
          'damage',
          () => setClass(damage, 'on', true),
          () => setClass(damage, 'on', false),
          FLASH_MS.damage,
        );
        return;
      }
      flashFor(
        'crosshair',
        () => {
          crosshair.dataset['flash'] = kind;
        },
        () => {
          delete crosshair.dataset['flash'];
        },
        FLASH_MS[kind],
      );
    },
    update: (view) => {
      setText(wave, view.wave);
      setText(clock, view.clock);
      setText(score, view.score);
      setText(hp, `♥ ${view.hp}`);
      setText(weapon, view.weapon);
      setText(ammoCount, view.ammo.text);
      setText(ammoWarning, view.ammo.reloading ? 'RELOADING' : view.ammo.low ? 'LOW AMMO' : '');
      ammo.dataset['state'] = view.ammo.reloading ? 'reloading' : view.ammo.low ? 'low' : 'ok';
      setHidden(ammoBar, !view.ammo.reloading);
      ammoFill.style.width = `${(view.ammo.progress * 100).toFixed(1)}%`;
      setClass(hp, 'low', view.hp <= 30);

      warningNodes.forEach((node, index) => {
        const warning = view.warnings[index];
        setHidden(node, warning === undefined);
        if (!warning) return;
        setText(node, warning.text);
        setClass(node, 'inside', warning.kind === 'INSIDE');
      });

      cardNodes.forEach((node, index) => {
        const card = view.cards[index];
        if (!card) return;
        setText(node, card.text);
        setClass(node, 'selected', card.selected);
        setClass(node, 'alert', card.alert);
        setClass(node, 'open', card.boards === 0);
      });

      setHidden(help, view.help === null);
      if (view.help !== null) setText(help, view.help);

      if (view.arrow === null) {
        if (lastArrow !== '') {
          arrow.hidden = true;
          lastArrow = '';
        }
        return;
      }
      const transform = `rotate(${view.arrow.angle.toFixed(2)}rad) translateY(-${UI.hud.arrowRadiusPx}px)`;
      if (transform !== lastArrow) {
        arrow.style.transform = transform;
        arrow.hidden = false;
        lastArrow = transform;
      }
    },
  };
}
