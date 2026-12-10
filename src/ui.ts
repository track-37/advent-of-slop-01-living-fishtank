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

/** A pointing hand: the thumb tool pushes guppies around with a swipe of the finger. */
const HAND_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path fill="currentColor" d="M10 2.2a2 2 0 0 1 2 2V12h4.6a2 2 0 0 1 2 2.3l-.9 5.4a2.2 2.2 0 0 1-2.2 1.8H9.6a2.2 2.2 0 0 1-1.7-.9l-3.5-4.6a1.7 1.7 0 0 1 1.3-2.7c.5 0 1 .2 1.4.7l.9 1.1V4.2a2 2 0 0 1 2-2z"/>' +
  '</svg>';

const TOOL_BUTTONS: ToolButton[] = [
  { glyph: '❄', label: 'Snow walls — draw slippery ridges for guppies to slide on', tool: 'wall' },
  { glyph: '◎', label: 'Booster hoops — click to place, drag the sides to aim the arrows', tool: 'hoop' },
  { glyph: '♪', label: 'Bells — click to place, pick the note it rings', tool: 'bell' },
  { glyph: '⌫', label: 'Eraser — cut parts off the snow, or take bells and hoops apart', tool: 'erase', icon: ERASER_ICON },
  { glyph: '☝', label: 'Thumb — push guppies around with a swipe of the finger, even through the water', tool: 'thumb', icon: HAND_ICON },
];

export class Ui {
  readonly toolbar: HTMLElement;
  private toolButtons = new Map<Tool, HTMLButtonElement>();
  private soundButton: HTMLButtonElement;
  private picker: HTMLElement;
  private chips: HTMLButtonElement[] = [];
  private open = false;
  private pickHandler: ((note: number) => void) | null = null;
  private askBox: HTMLElement;
  private askMessage: HTMLElement;
  private askHandler: (() => void) | null = null;
  private helpBox: HTMLElement;
  private helpBubble: HTMLButtonElement;
  private isMuted = false;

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
    sound.addEventListener('click', () => {
      this.isMuted = !this.isMuted;
      hooks.onMute(this.isMuted);
    });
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

    // The "are you sure?" for clearing: small, centred, and only ever for the clear button.
    const ask = document.createElement('div');
    ask.id = 'ask';
    ask.hidden = true;
    ask.setAttribute('role', 'alertdialog');
    const askText = document.createElement('p');
    askText.id = 'askText';
    const askRow = document.createElement('div');
    askRow.className = 'row';
    const keep = document.createElement('button');
    keep.type = 'button';
    keep.textContent = 'Keep drawing';
    keep.addEventListener('click', () => this.hideAsk());
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'yes';
    yes.textContent = 'Clear it';
    yes.addEventListener('click', () => {
      const handler = this.askHandler;
      this.hideAsk();
      handler?.();
    });
    askRow.append(keep, yes);
    ask.append(askText, askRow);
    document.body.append(ask);
    this.askBox = ask;
    this.askMessage = askText;

    // The help menu: open on a tab's first load, minimises to a little bubble, and remembers
    // for the rest of the visit.
    const help = document.createElement('div');
    help.id = 'help';
    help.hidden = true;
    help.setAttribute('role', 'dialog');
    help.setAttribute('aria-label', 'How the machine works');
    const head = document.createElement('div');
    head.className = 'head';
    const title = document.createElement('h2');
    title.textContent = 'The guppy machine, briefly';
    const min = document.createElement('button');
    min.type = 'button';
    min.className = 'min';
    min.textContent = '—';
    min.title = 'Minimise the help';
    min.setAttribute('aria-label', 'Minimise help');
    min.addEventListener('click', () => this.minimiseHelp());
    head.append(title, min);
    const list = document.createElement('ul');
    const lines: [string, string][] = [
      ['❄', 'Snow walls — drag to draw slippery ridges; guppies slide along them.'],
      ['◎', 'Booster hoops — click to place, then drag the sides to aim the arrows. With them, against them, tail-first.'],
      ['♪', 'Bells — click to place and pick the note; every guppy that swims past rings it.'],
      ['⌫', 'Eraser — cut pieces off the snow, or take bells and hoops apart. One undo puts it all back.'],
      ['☝', 'Thumb — push guppies around with a swipe of the finger, even through the water. Nothing gets drawn or broken.'],
      ['·', 'Click the dispenser to release another guppy, as many as you like.'],
      ['·', 'A quick tap near a flying guppy nudges it. Miss the tank and it is gone; loiter a minute and it ghosts away.'],
      ['·', 'Keys 1–5 pick tools, Ctrl+Z undoes, H opens this help again.'],
    ];
    for (const [glyph, text] of lines) {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = glyph;
      li.append(b, ` ${text}`);
      list.append(li);
    }
    help.append(head, list);
    const bubble = document.createElement('button');
    bubble.type = 'button';
    bubble.id = 'helpBubble';
    bubble.hidden = true;
    bubble.textContent = '?';
    bubble.title = 'How the machine works';
    bubble.setAttribute('aria-label', 'Open help');
    bubble.addEventListener('click', () => this.openHelp());
    document.body.append(help, bubble);
    this.helpBox = help;
    this.helpBubble = bubble;

    // Every load opens with the help; minimising is a courtesy for this visit, not a memory.
    this.openHelp();
  }

  setTool(tool: Tool): void {
    for (const [t, b] of this.toolButtons) {
      const on = t === tool;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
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
    // The help bubble tucks in above the docked footer when there is one.
    this.helpBubble.style.left = '12px';
    this.helpBubble.style.bottom = docked ? '60px' : '12px';
  }

  /** The "are you sure?" for destructive buttons. */
  askConfirm(message: string, onYes: () => void): void {
    this.askMessage.textContent = message;
    this.askHandler = onYes;
    this.askBox.hidden = false;
  }

  hideAsk(): void {
    if (this.askBox.hidden) return;
    this.askBox.hidden = true;
    this.askHandler = null;
  }

  get askOpen(): boolean {
    return !this.askBox.hidden;
  }

  openHelp(): void {
    this.helpBox.hidden = false;
    this.helpBubble.hidden = true;
  }

  minimiseHelp(): void {
    this.helpBox.hidden = true;
    this.helpBubble.hidden = false;
  }

  toggleHelp(): void {
    if (this.helpBox.hidden) this.openHelp();
    else this.minimiseHelp();
  }

  get helpOpen(): boolean {
    return !this.helpBox.hidden;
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