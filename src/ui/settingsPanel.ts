import { BOOTH, UI } from '../config';
import type { Settings } from '../persistence/types';
import { button, el, setHidden, setText } from './dom';

export interface SettingsHandlers {
  onChange(change: Partial<Settings>): void;
  /** The volume slider was released: a good moment for a sample sound. */
  onVolumeCommit(): void;
  onClose(): void;
}

export interface SettingsPanel {
  readonly root: HTMLElement;
  show(settings: Settings): void;
  hide(): void;
  sync(settings: Settings): void;
}

function slider(
  id: string,
  min: number,
  max: number,
  step: number,
): { input: HTMLInputElement; row: HTMLElement; value: HTMLElement } {
  const row = el('label', 'setting');
  const input = el('input');
  input.type = 'range';
  input.id = id;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  const value = el('span', 'value label');
  return { input, row, value };
}

export function createSettingsPanel(handlers: SettingsHandlers): SettingsPanel {
  const root = el('section', 'screen settings');
  root.id = 'settings';
  const panel = el('div', 'panel settings-panel');
  panel.append(el('p', 'label accent', 'SETTINGS'));

  const { sensitivity: sens, volume: vol } = BOOTH.limits;
  const sensitivity = slider(
    'setting-sensitivity',
    sens.min,
    sens.max,
    UI.settings.sensitivityStep,
  );
  sensitivity.row.append(el('span', 'name', 'Sensitivity'), sensitivity.input, sensitivity.value);
  const volume = slider('setting-volume', vol.min, vol.max, UI.settings.volumeStep);
  volume.row.append(el('span', 'name', 'Volume'), volume.input, volume.value);

  const mute = button('', 'ghost small', 'setting-mute');
  const muteRow = el('div', 'setting');
  muteRow.append(el('span', 'name', 'Sound'), mute);
  const close = button('DONE', 'primary', 'close-settings');
  close.addEventListener('click', handlers.onClose);

  panel.append(sensitivity.row, volume.row, muteRow, close);
  root.append(panel);

  let muted = false;
  const render = (settings: Settings): void => {
    muted = settings.muted;
    if (sensitivity.input.valueAsNumber !== settings.sensitivity) {
      sensitivity.input.value = String(settings.sensitivity);
    }
    if (volume.input.valueAsNumber !== settings.volume) {
      volume.input.value = String(settings.volume);
    }
    setText(sensitivity.value, `${settings.sensitivity.toFixed(2)}×`);
    setText(volume.value, `${Math.round(settings.volume * 100)}%`);
    setText(mute, settings.muted ? 'MUTED' : 'ON');
    mute.setAttribute('aria-pressed', String(settings.muted));
  };

  sensitivity.input.addEventListener('input', () =>
    handlers.onChange({ sensitivity: sensitivity.input.valueAsNumber }),
  );
  volume.input.addEventListener('input', () =>
    handlers.onChange({ volume: volume.input.valueAsNumber }),
  );
  volume.input.addEventListener('change', handlers.onVolumeCommit);
  mute.addEventListener('click', () => handlers.onChange({ muted: !muted }));

  return {
    root,
    show: (settings) => {
      render(settings);
      setHidden(root, false);
    },
    hide: () => setHidden(root, true),
    sync: render,
  };
}
