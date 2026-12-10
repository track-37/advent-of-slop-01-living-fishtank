// The floating toolbar and the note picker — DOM, over the canvas, because buttons deserve real buttons.

import { NOTES, type Tool } from './level';

export type UiHooks = {
  onTool: (tool: Tool) => void;
  onUndo: () => void;
  onClear: () => void;
  onMute: (muted: boolean) => void;
};

type ToolButton = { glyph: string; label: string; tool: Tool; icon?: string };

/** A block eraser, tilted: silhouette in currentColor with a worn band across it. */
const ERASER_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path fill="currentColor" d="M15.6 3.7l4.7 4.7a2.6 2.6 0 0 1 0 3.7l-8.2 8.2H6.6l-3.3-3.3a2.6 2.6 0 0 1 0-3.7l8.6-8.6a2.6 2.6 0 0 1 3.7 0z"/>' +
  '<path d="M9.2 7.6l7.2 7.2" stroke="rgba(0,0,0,0.4)" stroke-width="1.6" fill="none"/>' +
  '</svg>';

const TOOL_BUTTONS: ToolButton[] = [
  { glyph: '❄', label: 'Snow walls — draw slippery ridges for guppies to slide on', tool: 'wall' },
  { glyph: '◎', label: 'Booster hoops — click to place, drag the sides to aim the arrows', tool: 'hoop' },
  { glyph: '♪', label: 'Bells — click to place, pick the note it rings', tool: 'bell' },
  { glyph: '⌫', label: 'Eraser — cut parts off the snow, or take bells and hoops apart', tool: 'erase', icon: ERASER_ICON },
];

export class Ui {
  readonly toolbar: HTMLElement;
  private toolButtons = new Map<Tool, HTMLButtonElement>();
  private soundButton: HTMLButtonElement;
  private picker: HTMLElement;
  private chips: HTMLButtonElement[] = [];
  private open = false;
  private pickHandler: ((note: number) => void) | null = null;

  constructor(hooks: UiHooks) {
    const bar = document.createElement('div');
    bar.id = 'toolbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Drawing tools');
    this.toolbar = bar;

    for (const spec of TOOL_BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      if (spec.icon !== undefined) b.innerHTML = spec.icon;
      else b.textContent = spec.glyph;
      b.title = spec.label;
      b.setAttribute('aria-label', spec.label);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => hooks.onTool(spec.tool));
      bar.append(b);
      this.toolButtons.set(spec.tool, b);
    }

    const sep = (): void => {
      const s = document.createElement('span');
      s.className = 'sep';
      bar.append(s);
    };

    const undo = document.createElement('button');
    undo.type = 'button';
    undo.textContent = '↶';
    undo.title = 'Undo the last change';
    undo.setAttribute('aria-label', 'Undo');
    undo.addEventListener('click', hooks.onUndo);
    bar.append(undo);

    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = '✕';
    clear.title = 'Clear the whole contraption (undo brings it back)';
    clear.setAttribute('aria-label', 'Clear');
    clear.addEventListener('click', hooks.onClear);
    bar.append(clear);

    sep();

    const sound = document.createElement('button');
    sound.type = 'button';
    sound.textContent = '♪';
    sound.title = 'Sound on — click to mute';
    sound.setAttribute('aria-label', 'Sound');
    sound.setAttribute('aria-pressed', 'true');
    sound.addEventListener('click', () => hooks.onMute(sound.getAttribute('aria-pressed') !== 'true'));
    bar.append(sound);
    this.soundButton = sound;

    const picker = document.createElement('div');
    picker.id = 'notePicker';
    picker.hidden = true;
    picker.setAttribute('role', 'menu');
    picker.setAttribute('aria-label', 'Tune the bell');
    NOTES.forEach((note, i) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = note.name;
      chip.setAttribute('role', 'menuitemradio');
      chip.setAttribute('aria-checked', 'false');
      chip.addEventListener('click', () => {
        const handler = this.pickHandler;
        this.hidePicker();
        handler?.(i);
      });
      picker.append(chip);
      this.chips.push(chip);
    });

    document.body.append(bar, picker);
    this.picker = picker;
  }

  setTool(tool: Tool): void {
    for (const [t, b] of this.toolButtons) {
      const on = t === tool;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  setMuted(muted: boolean): void {
    this.soundButton.classList.toggle('muted', muted);
    this.soundButton.setAttribute('aria-pressed', String(!muted));
    this.soundButton.title = muted ? 'Sound is muted — click to unmute' : 'Sound on — click to mute';
  }

  /** Landscape floats the pill at the bottom edge; portrait docks it as the footer bar. */
  positionToolbar(docked: boolean): void {
    this.toolbar.classList.toggle('docked', docked);
    if (docked) {
      this.toolbar.style.left = '0';
      this.toolbar.style.right = '0';
      this.toolbar.style.transform = 'none';
      this.toolbar.style.bottom = '0';
    } else {
      this.toolbar.style.left = '50%';
      this.toolbar.style.right = '';
      this.toolbar.style.transform = 'translateX(-50%)';
      this.toolbar.style.bottom = '12px';
    }
  }

  showPicker(sx: number, sy: number, current: number, onPick: (note: number) => void): void {
    this.chips.forEach((chip, i) => chip.setAttribute('aria-checked', String(i === current)));
    this.picker.hidden = false;
    this.open = true;
    this.pickHandler = onPick;
    const w = this.picker.offsetWidth;
    const h = this.picker.offsetHeight;
    const left = Math.min(Math.max(8, sx - w / 2), window.innerWidth - w - 8);
    let top = sy - h - 30;
    if (top < 8) top = sy + 30;
    top = Math.min(top, window.innerHeight - h - 8);
    this.picker.style.left = `${Math.round(left)}px`;
    this.picker.style.top = `${Math.round(top)}px`;
  }

  hidePicker(): void {
    if (!this.open) return;
    this.picker.hidden = true;
    this.open = false;
    this.pickHandler = null;
  }

  get pickerOpen(): boolean {
    return this.open;
  }
}