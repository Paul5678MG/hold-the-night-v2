import { button, el, setHidden, setText } from './dom';

export interface PauseScreen {
  readonly root: HTMLElement;
  show(): void;
  hide(): void;
  setSeconds(seconds: number): void;
}

/** Shown when focus is lost during a run. The clock keeps running behind it. */
export function createPause(onResume: () => void): PauseScreen {
  const root = el('section', 'screen pause');
  root.id = 'pause';
  const panel = el('div', 'panel pause-panel');
  const seconds = el('p', 'pause-text', '');
  seconds.id = 'pause-seconds';
  const resume = button('RESUME', 'primary large', 'resume-run');
  resume.addEventListener('click', onResume);
  panel.append(
    el('p', 'label accent', 'FOCUS LOST'),
    el('p', 'pause-lead', 'The night does not wait.'),
    seconds,
    resume,
  );
  root.append(panel);

  return {
    root,
    show: () => setHidden(root, false),
    hide: () => setHidden(root, true),
    setSeconds: (value) => setText(seconds, `Resume within ${value} s or the run is dropped.`),
  };
}
