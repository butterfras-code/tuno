import { tugParts } from './tug-parts.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { movableReady, type DoSystem } from '../domain/solfege.ts';
import { expansionPlan } from '../engine/adaptive.ts';
import { rosterIcon } from './roster-icon.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { captureRange, rangePreset } from '../sharing.ts';
import { isVersion2, storedForm } from '../domain/saved-range.ts';
import { savedContext } from '../persistence/operations.ts';
import type { NotesActivity } from '../sharing.ts';
import { pauseSurface } from './pause.ts';
import { resultReward } from './result-reward.ts';
import { resultOverview, resultMetric, scoreHint } from './results.ts';
import headToHeadIcon from '../../../official/assets/uno-head-to-head.svg';
import sideBySideIcon from '../../../official/assets/uno-side-by-side.svg';
import passAndPlayIcon from '../../../official/assets/uno-pass-and-play.svg';
import { recommendAction, actionButton, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { defaultPreset, fingerprint, clefForPitch, findPresetSource, normalizePreset, presets } from '../domain/presets.ts';
import type { Preset } from '../domain/presets.ts';
import { Challenge, describeRules } from '../engine/challenge.ts';
import type { ChallengeRules } from '../engine/challenge.ts';
import { MAX_PLAYERS, canPair, tooSmallToPair, displayNames, schedule, standings } from '../engine/multiplayer.ts';
import type { Format, PlayerEntry } from '../engine/multiplayer.ts';
import { PressGate } from '../engine/practice.ts';
import type { PromptToken } from '../engine/practice.ts';
import { NotesProgress } from '../engine/progress.ts';
import type { Context } from '../persistence/store.ts';
import { NotesStore } from '../persistence/store.ts';
import { noteEntry, keyboardGuidanceKey } from './note-entry.ts';
import { activitySetup } from './activity-setup.ts';
import { challengeSetup } from './challenge-setup.ts';
import { multiplayerPresetSetup } from './multiplayer-preset-setup.ts';
import { button } from './setup.ts';
import { renderStaff } from './staff.ts';
import { segments } from './range-editor.ts';

interface Player extends PlayerEntry { preset: Preset; profileId?: string; notesChosen: boolean }
interface Lane {
  player: Player; session: Challenge; progress: NotesProgress;
  node: HTMLElement; heading: HTMLElement; status: HTMLElement; stats: HTMLElement; announcement: HTMLElement;
  staff: HTMLElement; feedback: ReturnType<typeof noteEntry>['feedback']; note: HTMLElement; intro: HTMLElement;
  cue: HTMLElement; dog: ReturnType<typeof animatedUno>; answers: ReturnType<typeof noteEntry>;
  keyHelp: HTMLElement; recorded: boolean; prompt: string; phase: string; inputSince: number; tenSeconds: boolean;
}
const leftLetters = ['Q','W','E','R','T','Y','U'];
const rightLetters = ['Z','X','C','V','B','N','M'];
const letterNames = ['A','B','C','D','E','F','G'] as const;
const modifierCodes = [['Digit1','Digit2','Digit3'],['Digit8','Digit9','Digit0']];
const accuracy = (s: Challenge) => s.accuracy === null ? '—' : `${Math.round(s.accuracy * 100)}%`;
const seconds = (ms: number) => (Math.floor(ms) / 1000).toFixed(2);

interface SoloSelection {
  preset: Preset | undefined;
  signature: boolean;
  adaptive: boolean;
  solfege: DoSystem | undefined;
}

export function multiplayerView(store: NotesStore, solo?: SoloSelection) {
  let tug: ReturnType<typeof import('./chromatic-tug.ts').chromaticTug> | undefined;
  const node = el('section','multiplayer-view'); node.setAttribute('aria-label','Multi Player'); node.hidden = true;
  let keyboardGuidance = true;
  const setup = el('section','multiplayer-setup');
  const rosterSection = el('section','multiplayer-roster-section');
  const roster = el('div','multiplayer-roster'); roster.setAttribute('role','group'); roster.setAttribute('aria-label','Players');
  const add = button('Add player',() => { if (players.length < MAX_PLAYERS && commitEditor()) openPlayerEditor(newPlayer(players.length+1),true,add); });
  add.classList.add('multiplayer-add'); add.textContent = '+'; add.setAttribute('aria-label','Add player');
  const playerMenu = el('div','multiplayer-player-menu'); playerMenu.id = 'multiplayer-player-menu';
  playerMenu.setAttribute('popover','auto'); playerMenu.setAttribute('role','dialog'); playerMenu.setAttribute('aria-label','Choose player');
  rosterSection.append(roster);
  const editor = el('section','multiplayer-editor');
  const presetUI = multiplayerPresetSetup(store,'multi-',() => players,() => selectedId);
  const setupDog = animatedUno(); setupDog.pose('rest'); presetUI.companion.append(setupDog.node);
  editor.append(presetUI.node);
  const rules = challengeSetup('Multi Player Mode',true); rules.node.hidden = false;
  const format = segments<Format>('Play Style',[['turns','Pass and Play'],['pairs','Side by Side'],['head-to-head','Head to Head']],value => { selectedFormat = value; pairsWaiting = false; refreshFormat(); refreshSetupInfo(); });
  let linkedStyle = false;
  // Side by Side was chosen, but the screen is too small now. It returns when there is room.
  let pairsWaiting = false;
  let selectedFormat: Format = 'pairs';
  format.node.className = 'practice-mode-choices';
  format.buttons.forEach(control => control.classList.add('range-content-button'));
  const phoneSized = () => tooSmallToPair(window.innerWidth, window.innerHeight);
  let phone = phoneSized();
  function refreshFormat() {
    // A shared activity keeps the style its sender chose, with the notice during play.
    const unavailable = phone && !linkedStyle;
    if (unavailable && selectedFormat === 'pairs') { selectedFormat = 'turns'; pairsWaiting = true; }
    else if (!unavailable && pairsWaiting) { selectedFormat = 'pairs'; pairsWaiting = false; }
    format.update([selectedFormat]);
    format.buttons.forEach(control => {
      const mark = el('span','range-content-mark',control.getAttribute('aria-pressed') === 'true' ? '✓' : '');
      mark.setAttribute('aria-hidden','true');
      const heading = el('span','multiplayer-style-heading'); heading.append(el('span','',control.getAttribute('aria-label')!),mark);
      control.hidden = unavailable && control.dataset.value === 'pairs';
      const hintText = { turns: 'Take turns', pairs: 'Sit together', 'head-to-head': 'Face each other' }[control.dataset.value as Format];
      const hint = el('span','multiplayer-style-hint',hintText);
      hint.id = `multiplayer-style-hint-${control.dataset.value}`; control.setAttribute('aria-describedby',hint.id);
      const illustration = el('img','multiplayer-style-icon');
      illustration.src = { turns: passAndPlayIcon, pairs: sideBySideIcon, 'head-to-head': headToHeadIcon }[control.dataset.value as Format];
      illustration.alt = '';
      control.replaceChildren(heading,illustration,hint);
    });
  }
  refreshFormat();
  const formatGroup = el('div','multiplayer-style-panel'); formatGroup.append(format.node);
  const roundSetup = el('section','multiplayer-round-setup');
  let adaptive = solo?.adaptive ?? store.profile()?.adaptive ?? false;
  const setAdaptation = (enabled: boolean) => { adaptive = enabled; updateSetupSummary(); };
  presetUI.onAdaptiveChoice(setAdaptation);
  roundSetup.append(rules.node);
  const setupError = el('p','feedback'); setupError.setAttribute('role','alert');
  const setupFullscreen = button('Enter fullscreen',toggleFullscreen); setupFullscreen.classList.add('multiplayer-setup-fullscreen');
  const start = actionButton('cta', 'Start round', () => startRound(!tug));
  start.setAttribute('aria-haspopup','dialog'); start.classList.add('multiplayer-start');
  const styleDialog = el('dialog','key-picker-dialog multiplayer-style-dialog');
  styleDialog.setAttribute('aria-labelledby','multiplayer-style-title');
  const styleTitle = el('h2','','Choose a play style'); styleTitle.id = 'multiplayer-style-title';
  const styleDescription = el('p','muted','How will you play this round?');
  const styleActions = el('div','control-row');
  const continueRound = button('Continue to round',() => { styleDialog.close(); startRound(); });
  continueRound.classList.add('control--primary');
  styleActions.append(button('Cancel',() => styleDialog.close()),continueRound);
  const inputLabel = el('label','setting','Answer with');
  const roundInput = el('select','control');
  roundInput.setAttribute('aria-label','Answer with');
  roundInput.append(new Option('Note names','names'),new Option('Solfège','solfege'));
  inputLabel.append(roundInput);
  let preferredSystem: DoSystem = solo?.solfege ?? 'movable';
  if (solo?.solfege) roundInput.value = 'solfege';
  const inputPreference = 'tunotes:multiplayer-answer-method';
  const systemPreference = 'tunotes:do-system';
  try {
    const remembered = localStorage.getItem(inputPreference);
    if (remembered === 'solfege' || remembered === 'names') roundInput.value = remembered;
    if (!solo?.solfege && localStorage.getItem(systemPreference) === 'fixed') preferredSystem = 'fixed';
  } catch { /* Session-only settings. */ }
  const systems = el('select','control');
  systems.setAttribute('aria-label','Solfège system');
  systems.append(new Option('Fixed Do','fixed'),new Option('Movable Do','movable'));
  systems.onchange = () => {
    preferredSystem = systems.value as DoSystem;
    try { localStorage.setItem(systemPreference,preferredSystem); } catch { /* Session-only settings. */ }
    refreshInput();
  };
  const inputHint = el('p','muted');
  // The sentence above the notes takes these in. Without it, they stand on their own.
  roundSetup.append(inputLabel,systems,inputHint);
  const setupAdaptive = () => tug?.adaptive() ?? adaptive;
  const supportsMovable = (preset: Preset) => movableReady(preset,setupAdaptive() ? expansionPlan(preset) : []);
  function refreshInput() {
    const available = players.some(player => supportsMovable(player.preset));
    systems.hidden = inputHint.hidden = roundInput.value !== 'solfege';
    systems.value = available ? preferredSystem : 'fixed';
    systems.options[1]!.disabled = !available;
    inputHint.textContent = 'Each player uses their written key. Keyless ranges and unsupported alterations use Fixed Do.';
  }
  roundInput.onchange = () => {
    try { localStorage.setItem(inputPreference,roundInput.value); } catch { /* Session-only settings. */ }
    refreshInput();
  };
  styleDialog.append(styleTitle,styleDescription,formatGroup,styleActions);
  styleDialog.addEventListener('click',event => {
    const rect = styleDialog.getBoundingClientRect();
    if (event.target === styleDialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) styleDialog.close();
  });
  const setupUI = activitySetup(editor,el('section'),'multiplayer',presetUI.rangeTrigger);
  setupUI.practiceLayout(true);
  const copyToAll = button('Copy to all',() => {
    if (!commitEditor()) return;
    const current = players.find(player => player.id === selectedId);
    if (!current?.notesChosen) return;
    for (const player of players) {
      player.preset = normalizePreset(structuredClone(current.preset));
      player.notesChosen = true;
    }
    setupError.textContent = ''; renderSetup();
  });
  copyToAll.classList.add('multiplayer-copy-all'); presetUI.rangeTrigger.after(copyToAll);
  const setupUtilities = el('div','multiplayer-setup-utilities'); setupUtilities.append(setupFullscreen);
  editor.prepend(setupUtilities);
  setupUI.node.append(roundSetup,setupError); setupUI.action(rosterSection); setupUI.action(start);
  setupUI.node.classList.add('ui-controls');
  setup.append(setupUI.node);

  const round = el('section','multiplayer-round'); round.hidden = true;
  const roundHeader = el('div','multiplayer-round-header');
  const roundTitle = el('h2'); roundTitle.tabIndex = -1;
  const roundSummary = el('p','muted multiplayer-round-summary');
  const roundActions = el('div','control-row');
  const ready = button('Ready',() => { const startAt = performance.now(); active.forEach(l => l.session.ready(startAt)); ready.hidden = true; resetInput(); renderRound(); }); ready.classList.add('control--primary');
  const pausedTurn = pauseSurface(() => pause.click());
  const pause = button('Pause',() => {
    if (active.some(l => l.session.state === 'paused')) {
      active.forEach(l => l.session.resume());
    } else active.forEach(l => l.session.pause());
    resetInput(); renderRound();
    if (!round.hidden) (ready.hidden ? pausedTurn.node.hidden ? pause : pausedTurn.resume : ready).focus({preventScroll:true});
  });
  const end = button('End round',() => { finishRound(); });
  const fullscreen = button('Enter fullscreen',toggleFullscreen);
  const fullscreenHelp = el('p','muted multiplayer-fullscreen-help'); fullscreenHelp.setAttribute('role','status');
  roundActions.append(ready,pause,fullscreen,end);
  const fitWarning = el('div','multiplayer-fit-warning'); fitWarning.hidden = true;
  const fitWarningText = el('p','','This screen may work better with Pass and Play. Switching starts a new round.');
  fitWarning.setAttribute('role','status');
  const restart = button('Switch to Pass and Play',() => { finishActive(true); selectedFormat = 'turns'; pairsWaiting = false; refreshFormat(); startRound(); });
  fitWarning.append(fitWarningText,restart);
  const panels = el('div','multiplayer-panels');
  roundHeader.append(roundTitle,roundSummary,roundActions,fullscreenHelp);
  round.append(roundHeader,panels);

  const result = el('section','multiplayer-result session-results'); result.hidden = true;
  const resultTitle = el('h2','','Round results'); resultTitle.tabIndex = -1;
  const resultSummary = el('p','muted');
  const board = el('div','multiplayer-board');
  let resultIndex = 0;
  const previousResult = button('Previous',() => selectResult(resultIndex-1));
  const nextResult = button('Next',() => selectResult(resultIndex+1));
  const resultPosition = el('span'); resultPosition.setAttribute('role','status');
  const resultNavigation = el('nav','result-navigation'); resultNavigation.setAttribute('aria-label','Player results');
  resultNavigation.append(previousResult,resultPosition,nextResult);
  function selectResult(index: number) {
    resultIndex = Math.max(0,Math.min(board.children.length-1,index));
    [...board.children].forEach((card,i) => { card.classList.toggle('result-card-selected',i === resultIndex); });
    previousResult.disabled = resultIndex === 0; nextResult.disabled = resultIndex === board.children.length-1;
    resultPosition.textContent = `${resultIndex+1} of ${board.children.length}`;
  }
  const resultActions = el('div','control-row result-controls');
  const retryResult = button('Retry',() => startRound()); retryResult.classList.add('control--primary');
  resultActions.append(retryResult,button('Edit setup',showSetup));
  result.append(resultTitle,resultSummary,board,resultNavigation,resultActions);
  node.append(setup,fitWarning,round,result,styleDialog,playerMenu);

  let players: Player[] = [newPlayer(1)];
  let selectedId = players[0]!.id;
  let rulesValue: ChallengeRules | undefined;
  let heats: Player[][] = [];
  let heatIndex = 0;
  let active: Lane[] = [];
  let completed = new Map<string,Challenge>();
  const sessionTreats = new Map<string,number>();
  const guestContexts = new Map<string,Context>();
  const gate = new PressGate();
  const held = [new Set<string>(),new Set<string>()];
  let requestedFullscreen = false;
  let disposed = false;

  function fullscreenSupported() { return document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function'; }
  function updateFullscreen() {
    fullscreen.hidden = !fullscreenSupported();
    setupFullscreen.hidden = fullscreen.hidden;
    fullscreen.textContent = document.fullscreenElement === document.documentElement ? 'Exit fullscreen' : 'Enter fullscreen';
    setupFullscreen.textContent = fullscreen.textContent;
    fullscreenHelp.textContent = !fullscreenSupported() && !matchMedia('(display-mode: standalone)').matches ? `For a view without browser bars, open ${brandNames.tunotes} from your Home Screen.` : '';
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement === document.documentElement) { await document.exitFullscreen(); return; }
    try {
      await document.documentElement.requestFullscreen();
      requestedFullscreen = true;
    } catch { fullscreenHelp.textContent = `Fullscreen is unavailable in this browser. You can open ${brandNames.tunotes} from your Home Screen.`; }
  }
  function leaveFullscreen() {
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen();
  }
  function fullscreenChanged() {
    updateFullscreen();
    if (requestedFullscreen && document.fullscreenElement !== document.documentElement) {
      requestedFullscreen = false;
      if (!round.hidden && active.some(l => l.session.state !== 'finished')) {
        active.forEach(l => l.session.pause()); resetInput(); renderRound();
      }
    }
    resize();
  }

  function newPlayer(number: number): Player {
    const profile = number === 1 ? store.profile() : undefined;
    return { id: crypto.randomUUID(), name: profile?.name ?? `Player ${number}`, preset: profile ? profilePreset(profile.defaultPresetId) : defaultPreset, profileId: profile?.id, notesChosen: false };
  }
  function profilePreset(id: string): Preset {
    // A default this version cannot read stays with the profile. The player starts on the first range.
    const source = findPresetSource(id, store.data.customPresets, 'catalog');
    return normalizePreset(source && !isVersion2(source) ? source : defaultPreset);
  }
  function pairFits() {
    const viewport = node.closest<HTMLElement>('.play-viewport');
    const visibleWidth = Math.min(window.innerWidth,window.visualViewport?.width ?? window.innerWidth,viewport?.clientWidth ?? Infinity);
    const visibleHeight = Math.min(window.innerHeight,window.visualViewport?.height ?? window.innerHeight,viewport?.clientHeight ?? Infinity);
    return canPair(visibleWidth,visibleHeight);
  }
  function refreshSetupInfo() {
    updateFullscreen(); updateSetupSummary();
  }
  function updateSetupSummary() {
    refreshInput();
    const remaining = players.filter(player => !player.notesChosen).length;
    // Start round takes the player to the first missing range when necessary.
    const currentChosen = players.find(player => player.id === selectedId)?.notesChosen;
    recommendAction(presetUI.rangeTrigger, !!remaining && !currentChosen);
    recommendAction(start, !remaining || !!currentChosen);
    start.dataset.notesRemaining = String(remaining);
    start.title = remaining ? `Choose notes for ${remaining} more ${remaining === 1 ? 'player' : 'players'} before starting.` : 'Start round';
    copyToAll.disabled = players.length < 2 || !players.find(player => player.id === selectedId)?.notesChosen;
    setupUI.summary(`${players.length} ${players.length === 1 ? 'player' : 'players'} · ${selectedFormat === 'turns' ? 'Pass and Play' : selectedFormat === 'pairs' ? 'Side by Side' : 'Head to Head'} · ${rules.summary()}${setupAdaptive() ? ' · Adapt Range on' : ''}`);
  }
  rules.onChange(updateSetupSummary);
  function focusSelectedPlayer() { roster.querySelector<HTMLElement>('.multiplayer-player-tab[aria-pressed="true"]')?.focus(); }
  let playerDialog: HTMLDialogElement | undefined;
  function closePlayerEditor() { playerDialog?.close(); playerMenu.hidePopover(); }
  function openPlayerEditor(player: Player,adding: boolean,anchor: HTMLElement) {
    closePlayerEditor();
    const index = adding ? players.length : players.indexOf(player);
    const dialog = document.createElement('dialog'); dialog.className = 'multiplayer-player-popover';
    dialog.setAttribute('aria-label',adding ? 'Add player' : `Edit Player ${index+1}`);
    const title = el('h3','',adding ? 'Add player' : 'Edit player');
    const form = document.createElement('form');
    const name = el('input','control'); name.value = player.name; name.maxLength = 40; name.required = true;
    name.setAttribute('aria-label',`Player ${index+1} name`);
    const nameLabel = el('label','setting','Name'); nameLabel.append(name);
    const profile = el('select','control'); profile.setAttribute('aria-label',`Player ${index+1} saved profile`);
    const guest = el('option','','Guest (this session)'); guest.value = ''; profile.append(guest);
    if (store.data.configuration.remember) store.data.profiles.forEach(saved => {
      const option = el('option','',saved.name); option.value = saved.id; profile.append(option);
    });
    profile.value = player.profileId ?? '';
    profile.addEventListener('change',() => {
      const saved = store.data.profiles.find(p => p.id === profile.value);
      if (saved) name.value = saved.name;
    });
    const profileLabel = el('label','setting','Saved profile'); profileLabel.append(profile);
    const actions = el('div','control-row');
    const cancel = button('Cancel',() => dialog.close()); cancel.type = 'button';
    const save = el('button','control control--primary','Save'); save.type = 'submit'; actions.append(cancel,save);
    form.append(nameLabel,profileLabel,actions); dialog.append(title,form); node.append(dialog); playerDialog = dialog;
    form.addEventListener('submit',event => {
      event.preventDefault();
      if (!name.value.trim()) { name.setCustomValidity('Enter a player name.'); name.reportValidity(); return; }
      const changedProfile = profile.value !== (player.profileId ?? '');
      player.name = name.value.trim(); player.profileId = profile.value || undefined;
      const saved = store.data.profiles.find(p => p.id === player.profileId);
      if (saved && (adding || changedProfile)) { player.preset = profilePreset(saved.defaultPresetId); }
      if (adding) { players.push(player); selectedId = player.id; setupUI.select('notes'); }
      dialog.close(); renderSetup(); focusSelectedPlayer();
    });
    name.addEventListener('input',() => name.setCustomValidity(''));
    dialog.addEventListener('close',() => { dialog.remove(); if (playerDialog === dialog) playerDialog = undefined; if (anchor.isConnected) anchor.focus(); });
    dialog.addEventListener('click',event => {
      const rect = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
    });
    dialog.showModal();
    const rect = anchor.getBoundingClientRect(), width = dialog.offsetWidth, height = dialog.offsetHeight;
    dialog.style.left = `${Math.max(8,Math.min(rect.right+8,innerWidth-width-8))}px`;
    dialog.style.top = `${Math.max(8,Math.min(rect.top,innerHeight-height-8))}px`;
    name.focus(); name.select();
  }
  function renderSetup() {
    const current = players.find(p => p.id === selectedId) ?? players[0]!; selectedId = current.id;
    const playerName = current.name.trim() || `Player ${players.indexOf(current)+1}`;
    presetUI.rangeContext(playerName);
    presetUI.rangeTrigger.replaceChildren(el('span','','Choose Notes'));
    presetUI.rangeTrigger.setAttribute('aria-label',`Choose Notes — ${playerName}`);
    updateSetupSummary();
    playerMenu.hidePopover(); roster.replaceChildren(); playerMenu.replaceChildren();
    players.forEach((player,index) => {
      const slot = el('div','multiplayer-slot');
      const tab = button(player.name.trim() || `Player ${index+1}`,() => { if (player.id === selectedId) { if (players.length > 1) playerMenu.togglePopover(); return; } if (!commitEditor()) return; selectedId = player.id; setupUI.select('notes'); renderSetup(); focusSelectedPlayer(); });
      tab.classList.add('multiplayer-player-tab'); tab.setAttribute('aria-label',`Select Player ${index+1}`);
      tab.setAttribute('aria-pressed',String(player.id === selectedId)); tab.setAttribute('aria-controls',editor.id);
      if (player.id === selectedId) {
        slot.classList.add('selected');
        if (players.length > 1) { tab.setAttribute('aria-haspopup','dialog'); tab.setAttribute('aria-expanded','false'); tab.setAttribute('aria-controls',playerMenu.id); }
        const order = el('div','multiplayer-player-order');
        order.append(el('span','',`Move ${player.name}`));
        if (index > 0) {
          const left = button(matchMedia('(min-width: 761px)').matches ? '↑' : '←',() => move(index,-1)); left.classList.add('multiplayer-move'); left.setAttribute('aria-label',`Move Player ${index+1} ${matchMedia('(min-width: 761px)').matches ? 'up' : 'left'}`); order.append(left);
        }
        slot.append(tab);
        if (index < players.length-1) {
          const right = button(matchMedia('(min-width: 761px)').matches ? '↓' : '→',() => move(index,1)); right.classList.add('multiplayer-move'); right.setAttribute('aria-label',`Move Player ${index+1} ${matchMedia('(min-width: 761px)').matches ? 'down' : 'right'}`); order.append(right);
        }
        if (players.length > 1) playerMenu.append(order);
      } else slot.append(tab);
      const edit = button('',() => { if (commitEditor()) openPlayerEditor(player,false,edit); });
      edit.append(rosterIcon('edit'));
      edit.classList.add('multiplayer-edit'); edit.setAttribute('aria-label',`Edit Player ${index+1}`);
      edit.setAttribute('aria-haspopup','dialog'); slot.append(edit);
      const remove = button('',() => {
        if (players.length === 1 || !commitEditor()) return;
        players.splice(index,1);
        if (selectedId === player.id) selectedId = players[Math.min(index,players.length-1)]!.id;
        renderSetup(); focusSelectedPlayer();
      });
      remove.classList.add('multiplayer-delete'); remove.setAttribute('aria-label',`Remove Player ${index+1}`);
      remove.disabled = players.length === 1; remove.append(rosterIcon('remove'));
      slot.append(remove);
      if (player.id === selectedId) {
        if (players.length > 1) {
          const expand = button('⌄',() => {}); expand.classList.add('multiplayer-player-expand');
          expand.setAttribute('aria-label','Choose player'); expand.setAttribute('popovertarget',playerMenu.id);
          expand.setAttribute('aria-haspopup','dialog'); expand.setAttribute('aria-expanded','false');
          slot.append(expand);
        }
        roster.append(slot);
      } else playerMenu.append(slot);
    });
    add.disabled = players.length >= MAX_PLAYERS; roster.append(add);
    presetUI.loadRange(current.preset);
    tug?.sync(true);
    refreshSetupInfo();
  }
  playerMenu.addEventListener('beforetoggle',event => {
    const open = (event as ToggleEvent).newState === 'open';
    const expand = roster.querySelector<HTMLElement>('.multiplayer-player-expand');
    expand?.setAttribute('aria-expanded',String(open));
    roster.querySelector('.multiplayer-player-tab')?.setAttribute('aria-expanded',String(open));
    if (!open) return;
    const rect = roster.getBoundingClientRect();
    const top = Math.min(rect.bottom+8,innerHeight-120);
    playerMenu.style.width = `${Math.min(Math.max(rect.width,300),innerWidth-24)}px`;
    playerMenu.style.left = `${Math.max(12,Math.min(rect.left,innerWidth-Math.min(Math.max(rect.width,300),innerWidth-24)-12))}px`;
    playerMenu.style.top = `${Math.max(12,top)}px`;
    playerMenu.style.maxHeight = `${innerHeight-Math.max(12,top)-12}px`;
  });
  function move(index: number,delta: number) { if (!commitEditor()) return; const [player] = players.splice(index,1); players.splice(index+delta,0,player!); renderSetup(); focusSelectedPlayer(); }
  presetUI.onChange(() => { const player = players.find(p => p.id === selectedId); const chosen = presetUI.selected(); if (player && chosen) { player.preset = chosen; updateSetupSummary(); } });
  presetUI.onRangeChoice(() => {
    const player = players.find(p => p.id === selectedId);
    if (player) player.notesChosen = true;
    updateSetupSummary();
  });
  function commitEditor() {
    if (tug && !tug.commit()) return false;
    if (!presetUI.selected()) return false;
    if (!presets.some(p => p.id === presetUI.selected()!.id)) {
      const saved = presetUI.saveForRoster();
      if (!saved && tug) setupError.textContent = 'Could not keep these notes for the round. Choose another range.';
      return !!saved;
    }
    return true;
  }

  async function startRound(chooseStyle = false) {
    if (start.disabled) return;
    setupError.textContent = '';
    if (!commitEditor()) { setupError.textContent = 'Fix the selected preset before starting.'; return; }
    const unconfigured = players.find(player => !player.notesChosen);
    if (unconfigured) {
      selectedId = unconfigured.id; setupUI.select('notes'); renderSetup();
      if (tug) tug.focus(); else presetUI.rangeTrigger.click();
      return;
    }
    const names = players.map(p => p.name.trim());
    if (names.some(n => !n)) { setupUI.select('notes'); setupError.textContent = 'Give each player a name.'; return; }
    const profiles = players.map(p => p.profileId).filter(Boolean);
    if (new Set(profiles).size !== profiles.length) { setupError.textContent = 'Use each saved profile for one player in a round.'; return; }
    const nextRules = rules.read(); if (!nextRules) return;
    if (chooseStyle && !linkedStyle) {
      styleDialog.showModal();
      format.buttons.find(control => control.dataset.value === selectedFormat)?.focus();
      return;
    }
    finishActive(true);
    start.disabled = true;
    await store.refresh();
    start.disabled = false;
    if (disposed) return;
    active.forEach(l => { l.feedback.clear(); l.dog.dispose(); }); active = [];
    rulesValue = nextRules; completed = new Map(); sessionTreats.clear(); heatIndex = 0;
    players.forEach((p,i) => { p.name = names[i]!; });
    heats = schedule(players.map(p => ({...p,preset:structuredClone(p.preset)})), selectedFormat);
    round.classList.toggle('multiplayer-round--turns',selectedFormat === 'turns');
    round.classList.toggle('multiplayer-round--head-to-head',selectedFormat === 'head-to-head');
    updateFullscreen();
    setup.hidden = true; result.hidden = true; round.hidden = false;
    prepareHeat();
  }
  function makeLane(player: Player): Lane {
    const contextKey = fingerprint(player.preset,adaptive,'challenge');
    const context = player.profileId ? savedContext(store.data.profiles.find(p => p.id === player.profileId),player.preset,adaptive,'challenge') : guestContexts.get(`${player.id}:${contextKey}`);
    const session = new Challenge(player.preset,rulesValue!,() => performance.now(),Math.random,{ adaptive, notes: context?.notes, learning: context?.learning });
    store.beginRound(session, player.profileId);
    const progress = new NotesProgress(player.profileId ? store.challengeBenchmarkFor(player.profileId,player.preset,adaptive,rulesValue!) : 10);
    const displayName = displayNames(players).get(player.id)!;
    const panel = el('section','multiplayer-panel'); panel.setAttribute('aria-label',`${displayName} note area`);
    const heading = el('h3','',displayName); const status = el('p','multiplayer-status'); status.setAttribute('role','timer'); status.setAttribute('aria-live','off');
    const announcement = el('p','multiplayer-announcement'); announcement.setAttribute('role','status'); announcement.setAttribute('aria-live','polite');
    const stats = el('p','muted'); const staff = el('div','staff-panel');
    const note = el('div','multiplayer-note'); note.append(staff);
    const cue = el('strong','multiplayer-cue');
    const intro = el('div','multiplayer-intro');
    intro.append(cue,el('p','muted',player.preset.name));
    const dog = animatedUno(); dog.pose('wag');
    const lane = { player, session, progress, node: panel, heading, status, stats, announcement, staff, feedback: undefined as unknown as ReturnType<typeof noteEntry>['feedback'], note, intro, cue, dog, answers: undefined as unknown as ReturnType<typeof noteEntry>, keyHelp: el('p','muted keyboard-help'), recorded: false, prompt: '', phase: '', inputSince: 0, tenSeconds: false };
    const movable = supportsMovable(player.preset);
    lane.answers = noteEntry((answer,token) => submit(lane,answer,token), {
      movableDoAllowed: () => movable, shared: true, question: () => [session.pitch], concurrentPointers: true, guidance: () => { try { return localStorage.getItem(keyboardGuidanceKey) !== 'false'; } catch { return keyboardGuidance; } },
      showKeySignature: () => store.data.configuration.showKeySignature,
      disableGuidance: () => { keyboardGuidance = false; try { localStorage.setItem(keyboardGuidanceKey,'false'); } catch { /* Session stays usable without storage. */ } },
    });
    if (roundInput.value !== 'names') {
      lane.answers.syncPreset(player.preset);
      lane.answers.setMethod('solfege');
      lane.answers.solfege.setSystem(preferredSystem);
    }
    lane.feedback = lane.answers.feedback;
    panel.append(heading,status,stats,announcement,note,intro,dog.node,lane.answers.status,lane.answers.node,lane.keyHelp);
    return lane;
  }
  function prepareHeat() {
    active.forEach(l => { l.feedback.clear(); l.dog.dispose(); });
    active = heats[heatIndex]!.map(makeLane);
    updateKeyHelp();
    panels.replaceChildren(...active.map(l => { const seat = el('div','multiplayer-seat'); seat.append(l.node); return seat; }));
    resetInput();
    roundTitle.textContent = selectedFormat !== 'turns' ? `Heat ${heatIndex+1} of ${heats.length}` : `Turn ${heatIndex+1} of ${heats.length}`;
    roundSummary.textContent = describeRules(rulesValue!);
    const turns = selectedFormat === 'turns';
    ready.textContent = turns ? 'I’m ready!' : 'Ready';
    if (turns) {
      const lane = active[0]!;
      lane.node.append(ready);
      lane.intro.append(el('span','turn-rules',roundSummary.textContent),pausedTurn.node);
      if (heatIndex > 0) lane.heading.prepend(el('span','turn-pass','Pass to '));
    } else roundActions.prepend(ready);
    ready.hidden = false; pause.hidden = true; fitWarning.hidden = true;
    renderRound();
    roundTitle.focus({preventScroll:true});
  }
  function record(lane: Lane) {
    if (lane.recorded || lane.session.state !== 'finished') return;
    lane.recorded = true; completed.set(lane.player.id,lane.session);
    sessionTreats.set(lane.player.id,lane.progress.treats);
    store.record(lane.player.profileId,lane.session); store.flush();
  }
  function finishActive(partial = false) {
    for (const lane of active) {
      if (partial && lane.session.state !== 'finished') lane.session.finish();
      record(lane);
    }
  }
  function finishRound() {
    finishActive(true); resetInput();
    fitWarning.hidden = true;
    leaveFullscreen();
    round.hidden = true; setup.hidden = true; result.hidden = false;
    renderResults(); resultTitle.focus({preventScroll:true});
  }
  function renderResults() {
    board.replaceChildren();
    const named = displayNames(players);
    const entries = players.filter(p => completed.has(p.id)).map(p => ({ player:p, session:completed.get(p.id)! }));
    const rows = standings(entries,rulesValue!);
    resultSummary.textContent = `${rulesValue!.goal === 'timed' ? 'Higher points rank first.' : 'Lower qualifying time ranks first.'} Differentiated practice across presets.`;
    for (const row of rows) {
      const item = el('section','multiplayer-result-row');
      const heading = el('h3','',`${row.rank ? `#${row.rank} · ` : ''}${named.get(row.player.id)}`);
      const main = el('strong','multiplayer-result-value',rulesValue!.goal === 'timed' ? `${row.session.score.toFixed(2)} points` : `${seconds(row.session.activeMs)} seconds`);
      const detail = el('div','practice-result-metrics');
      detail.append(resultMetric(`${row.session.correct}/${row.session.attempts}`,' correct'),resultMetric(accuracy(row.session),'Accuracy ',true),resultMetric(String(row.session.bestStreak),'Best streak ',true));
      const hint = el('p','practice-result-score-hint',row.session.rules.goal === 'target' && row.session.end !== 'completed' ? 'Time played' : scoreHint(rulesValue!));
      const status = el('p','muted',
        !row.session.attempts ? 'No score · unranked'
        : row.session.qualified ? 'Qualified'
        : row.session.end === 'timeout' && row.session.rules.goal === 'target' ? `${row.session.correct}/${row.session.rules.target} correct · Time’s up · unranked`
        : row.session.end === 'partial' ? 'Ended early · unranked'
        : row.session.interrupted ? 'Paused · unranked'
        : 'Below the accuracy goal · unranked');
      const reward = resultReward();
      reward.update(sessionTreats.get(row.player.id) ?? 0,!row.rank ? 'rest' : row.rank === 1 ? 'treat' : 'happy');
      item.classList.toggle('multiplayer-result-winner',row.rank === 1);
      if (row.rank === 1) status.textContent = 'Winner · Qualified';
      const stats = el('div','practice-result-stats'); stats.append(main,hint);
      const overview = resultOverview(stats,reward.node,detail);
      overview.update(row.session.attempts);
      item.append(heading,overview.node,detail,status); board.append(item);
    }
    for (const player of players.filter(p => !completed.has(p.id))) {
      const item = el('section','multiplayer-result-row');
      const reward = resultReward(); reward.update(0,'rest');
      item.append(el('h3','',named.get(player.id)!),reward.node,el('p','muted','Not played · unranked'));
      item.classList.add('not-played');
      board.append(item);
    }
    selectResult(0);
  }
  function showSetup() {
    leaveFullscreen();
    fitWarning.hidden = true;
    finishActive(true); resetInput(); active.forEach(l => { l.feedback.clear(); l.dog.dispose(); }); active = []; panels.replaceChildren();
    setup.hidden = false; round.hidden = true; result.hidden = true; renderSetup();
  }
  function renderRound() {
    if (round.hidden) return;
    const paused = active.some(l => l.session.state === 'paused');
    const pausedPass = selectedFormat === 'turns' && paused;
    pausedTurn.node.hidden = !pausedPass;
    pause.hidden = pausedPass || (!paused && active.every(l => l.session.phase === 'ready' || l.session.state === 'finished'));
    pause.classList.toggle('control--primary',paused);
    pause.textContent = paused ? 'Resume' : 'Pause';
    fitWarning.hidden = selectedFormat !== 'pairs' || pairFits();
    ready.hidden = !active.every(l => l.session.phase === 'ready' && l.session.state === 'running');
    for (const lane of active) {
      const s = lane.session;
      const phase = s.state === 'finished' ? 'finished' : s.state === 'paused' ? 'paused' : s.phase;
      lane.node.dataset.phase = phase;
      const handoff = selectedFormat === 'turns' && phase === 'ready';
      lane.stats.hidden = handoff;
      lane.cue.hidden = handoff || pausedPass;
      lane.intro.querySelector('p')!.hidden = pausedPass;
      lane.status.hidden = handoff || (selectedFormat === 'turns' && phase === 'paused');
      lane.status.textContent = handoff ? '' : phase === 'ready' ? 'Ready' : phase === 'countdown' ? `Starting in ${s.countdown}` : phase === 'paused' ? 'Paused' : phase === 'finished' ? 'Finished' : `${(s.remainingMs/1000).toFixed(1)} s remaining`;
      lane.stats.textContent = `${s.correct}${s.rules.goal === 'target' ? ` / ${s.rules.target}` : ''} correct · ${s.attempts} attempts`;
      lane.cue.textContent = handoff ? '' : phase === 'ready' ? 'Ready?' : phase === 'countdown' ? String(s.countdown) : phase === 'paused' ? 'Paused' : 'Finished';
      lane.intro.hidden = phase === 'playing';
      lane.note.hidden = phase !== 'playing';
      lane.answers.status.hidden = phase !== 'playing'; lane.answers.node.hidden = phase !== 'playing'; lane.keyHelp.hidden = phase !== 'playing';
      if (phase !== 'playing') lane.feedback.clear();
      if (phase !== lane.phase) {
        lane.phase = phase; lane.inputSince = performance.now();
        lane.announcement.textContent = phase === 'playing' ? `${displayNames(players).get(lane.player.id)}: Go!` : phase === 'paused' ? 'Paused. Resume when ready.' : phase === 'finished' ? 'Finished.' : handoff ? lane.heading.textContent! : phase === 'ready' ? 'Ready when you are.' : '';
        lane.dog.look(false);
        lane.dog.pose(phase === 'playing' ? lane.progress.pose : phase === 'finished' ? 'happy' : phase === 'paused' ? 'rest' : 'wag');
        lane.answers.reset();
      }
      if (phase === 'playing') {
        if (!lane.tenSeconds && s.remainingMs <= 10000) { lane.tenSeconds = true; lane.announcement.textContent = '10 seconds left.'; }
        const identity = `${s.session}:${s.prompt}:${store.data.configuration.showKeySignature ?? false}`;
        if (lane.prompt !== identity) { lane.prompt = identity; lane.inputSince = performance.now(); lane.staff.replaceChildren(renderStaff(s.pitch,clefForPitch(s.preset,s.pitch),s.preset.key,s.preset.keyless,store.data.configuration.showKeySignature,undefined,undefined,selectedFormat === 'turns' ? 'turn' : 'normal')); }
      }
      if (phase === 'playing') { lane.feedback.mount(lane.staff.querySelector('svg')!); }
      lane.answers.update(s.activePreset,s.token,phase !== 'playing' || s.state !== 'running');
      lane.answers.shortcuts(indexModifiers(active.indexOf(lane)), active.indexOf(lane) === 0 ? leftLetters : rightLetters);
      showModifier(lane);
      if (phase === 'finished') { lane.intro.querySelector('p')!.textContent = !s.attempts ? 'No notes attempted. Waiting for the other player.' : `${s.correct}/${s.attempts} correct · ${accuracy(s)} accuracy. Waiting for the other player.`; record(lane); }
    }
    if (active.every(l => l.session.state === 'finished')) {
      if (heatIndex+1 < heats.length) { heatIndex++; prepareHeat(); }
      else finishRound();
    }
  }
  function submit(lane: Lane,answer: NoteAnswer,token: PromptToken) {
    const previousAnnouncement = lane.session.announcement;
    if (!active.includes(lane) || round.hidden || !lane.session.answer(token,answer)) return;
    const s = lane.session;
    store.observe(lane.player.profileId,s.preset,s.last!,s.adaptive,s.savedLearning,s);
    if (!lane.player.profileId) {
      const key = `${lane.player.id}:${fingerprint(s.preset,s.adaptive,'challenge')}`;
      guestContexts.set(key,{ fingerprint:fingerprint(s.preset,s.adaptive,'challenge'), version:1, updated:Date.now(), notes:structuredClone(s.learning.notes) as Context['notes'], ...(s.adaptive ? {learning:s.savedLearning} : {}) });
    }
    const reward = lane.progress.update(s.correct,s.streak,s.attempts);
    lane.dog.look(reward.look,-8);
    if (reward.treat) lane.dog.catch(lane.stats);
    else {
      lane.dog.pose(reward.pose);
      if (reward.nod) lane.dog.nod();
    }
    lane.answers.respond(s,reward,previousAnnouncement);
    renderRound();
  }
  function resetInput() { gate.reset(); held.forEach(set => set.clear()); active.forEach(l => { l.answers.reset(); l.answers.modifier(); }); }
  function updateKeyHelp() {
    const portrait = selectedFormat === 'head-to-head' && window.innerWidth < window.innerHeight;
    const seats = portrait ? ['Top','Bottom'] : ['Left','Right'];
    const keys = ['Q–U = A–G · hold 1/2/3','Z–M = A–G · hold 8/9/0'];
    active.forEach((lane,index) => {
      if (lane.answers.isSolfege) lane.answers.hint(lane.answers.solfege.context);
      const modifiers = index === 0 ? ' · 1 lower / 3 raise' : ' · 8 lower / 0 raise';
      lane.keyHelp.textContent = lane.answers.isSolfege
        ? `${seats[index]}: ${index === 0 ? 'Q–U' : 'Z–M'} = Do–Ti · ${lane.answers.solfege.system === 'fixed' ? 'Fixed' : 'Movable'} Do${lane.answers.alteredDegrees() ? modifiers : ''}`
        : `${seats[index]}: ${keys[index]} for ♭/♮/♯.`;
    });
  }
  function indexModifiers(index: number): [string,string,string] {
    const codes = modifierCodes[index] ?? modifierCodes[0]!;
    return [codes[0]!.replace('Digit',''),codes[1]!.replace('Digit',''),codes[2]!.replace('Digit','')];
  }
  function showModifier(lane: Lane) {
    const index = active.indexOf(lane); const set = held[index];
    const codes = modifierCodes[index] ?? modifierCodes[0]!;
    const heldCodes = codes.filter(code => set?.has(code));
    lane.answers.modifier(lane.session.phase === 'playing' && lane.session.state === 'running' && heldCodes.length === 1 ? heldCodes[0] === codes[0] ? -1 : heldCodes[0] === codes[2] ? 1 : 0 : undefined);
  }
  const keydown = (event: KeyboardEvent) => {
    if (node.hidden || round.hidden || event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable="true"]')) return;
    if (event.key === 'Enter' || event.key === ' ') {
      const focused = active.find(lane => lane.answers.buttons.includes(event.target as HTMLButtonElement));
      if (focused) focused.answers.focusedKey(event, gate.down(event.code || event.key,event.repeat) && event.timeStamp >= focused.inputSince);
      return;
    }
    const code = event.code; const panelIndex = active.findIndex((_,i) => modifierCodes[i]?.includes(code) || (i === 0 ? leftLetters : rightLetters).some(letter => code === `Key${letter}`));
    if (panelIndex < 0) return;
    const lane = active[panelIndex]!; const set = held[panelIndex]!;
    event.preventDefault();
    if (!gate.down(code,event.repeat)) return;
    if (modifierCodes[panelIndex]!.includes(code)) { set.add(code); showModifier(lane); return; }
    if (lane.session.phase !== 'playing' || lane.session.state !== 'running' || event.timeStamp < lane.inputSince) return;
    const letters = panelIndex === 0 ? leftLetters : rightLetters;
    const index = letters.indexOf(code.slice(3));
    const letter = letterNames[index];
    const codes = modifierCodes[panelIndex]!; const pressed = codes.filter(v => set.has(v));
    if (lane.answers.isSolfege) {
      if (pressed.length < 2) lane.answers.syllableIndex(index,pressed[0] === codes[0] ? -1 : pressed[0] === codes[2] ? 1 : 0);
      return;
    }
    if (letter && pressed.length < 2) lane.answers.keyboard(letter,pressed[0] === codes[0] ? -1 : pressed[0] === codes[2] ? 1 : 0,pressed.length > 0,lane.session, hint =>
      hint.replace(/[↓→↑]/, arrow => codes[arrow === '↓' ? 0 : arrow === '↑' ? 2 : 1]!.replace('Digit','')).replace(` + ${letter} `, ` + ${letters[letterNames.indexOf(letter)]} `));
  };
  const keyup = (event: KeyboardEvent) => { gate.up(event.code); held.forEach(set => set.delete(event.code)); active.forEach(showModifier); };
  const visibility = () => { if (document.hidden) { active.forEach(l => l.session.pause()); resetInput(); store.flush(); renderRound(); } };
  const resize = () => {
    playerMenu.hidePopover();
    playerMenu.querySelectorAll<HTMLButtonElement>('.multiplayer-move').forEach(control => {
      const vertical = matchMedia('(min-width: 761px)').matches;
      const previous = / (up|left)$/.test(control.getAttribute('aria-label') ?? '');
      control.textContent = vertical ? previous ? '↑' : '↓' : previous ? '←' : '→';
      control.setAttribute('aria-label',(control.getAttribute('aria-label') ?? '').replace(/ (up|down|left|right)$/,` ${vertical ? previous ? 'up' : 'down' : previous ? 'left' : 'right'}`));
    });
    if (phone !== phoneSized()) { phone = !phone; if (round.hidden) refreshFormat(); }
    refreshSetupInfo();
    updateKeyHelp();
    if (!round.hidden) fitWarning.hidden = selectedFormat !== 'pairs' || pairFits();
  };
  const timer = setInterval(() => {
    if (round.hidden || disposed) return;
    let changed = false;
    for (const lane of active) {
      const s = lane.session;
      if (s.state === 'paused' || s.state === 'finished') continue;
      const before = s.state, phase = s.phase, prompt = s.prompt;
      s.tick(); if (s.phase === 'playing') s.advance(s.token);
      if (before !== s.state || phase !== s.phase || prompt !== s.prompt || s.phase === 'playing' || s.phase === 'countdown') changed = true;
    }
    if (changed) renderRound();
  },25);
  document.addEventListener('keydown',keydown); document.addEventListener('keyup',keyup);
  document.addEventListener('visibilitychange',visibility); document.addEventListener('fullscreenchange',fullscreenChanged);
  window.addEventListener('blur',resetInput); window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize); screen.orientation?.addEventListener('change',resize);
  window.addEventListener('orientationchange',resize);
  const surfaceResize = new ResizeObserver(resize); surfaceResize.observe(node);
  renderSetup();
  if (CHROMATIC_TUG_OPEN && solo) {
    // Seed once. After that, this roster owns its selections, even across tab switches.
    const initial = solo.preset;
    start.disabled = true;
    void tugParts().then(({ chromaticTug }) => {
      if (disposed) return;
      tug = chromaticTug(presetUI, {
        adapt: () => adaptive,
        shared: { choices: [roundInput,systems], hint: inputHint },
        preview: (preset, valid) => {
          const player = players.find(p => p.id === selectedId)!;
          if (valid && preset) {
            player.preset = normalizePreset(storedForm(preset));
            player.notesChosen = true;
          }
          start.disabled = !valid;
          updateSetupSummary();
        },
      });
      inputLabel.remove();
      tug.top.append(setupUtilities);
      setupUI.node.classList.add('tug-layout');
      start.removeAttribute('aria-haspopup');
      if (!pairFits()) { selectedFormat = 'turns'; pairsWaiting = false; }
      refreshFormat();
      roundSetup.prepend(formatGroup);
      renderSetup();
      if (initial) tug.sync(true, { preset: initial, signature: solo.signature });
      else {
        players[0]!.notesChosen = false;
        setupError.textContent = 'Your solo selection is empty. Choose notes here for Player 1.';
        updateSetupSummary();
      }
    }, () => { if (!disposed) start.disabled = false; });
  }
  return { node,
    captureActivity: (): NotesActivity => {
      if (!presetUI.selected() || tug && !tug.valid()) throw new Error('Apply a valid note range before sharing.');
      const roundRules = setup.hidden ? rulesValue : rules.read();
      if (!roundRules) throw new Error('Fix the round rules before sharing.');
      const signature = tug?.signature() ?? store.data.configuration.showKeySignature ?? false;
      const ranges = players.map(player => captureRange(player.preset, setupAdaptive(), signature));
      return {mode:'multiplayer',...(roundInput.value === 'solfege' ? {solfege:preferredSystem} : {}),ranges,pace:'instant',intro:false,rules:roundRules,format:selectedFormat};
    },
    loadActivity: (value: NotesActivity) => {
      roundInput.value = value.solfege ? 'solfege' : 'names';
      if (value.solfege) preferredSystem = value.solfege;
      players = value.ranges.map((range,index) => {
        const id = range.source.id === 'custom-shared' ? `custom-shared-player-${index+1}` : range.source.id;
        if (id.startsWith('custom-shared')) store.transientPreset(id);
        return {id:crypto.randomUUID(),name:`Player ${index+1}`,preset:rangePreset(range,id),notesChosen:true};
      });
      selectedId = players[0]!.id; adaptive = value.ranges[0]!.adaptive;
      store.data.configuration.showKeySignature = value.ranges[0]!.showKeySignature;
      selectedFormat = value.format; linkedStyle = true; pairsWaiting = false; rules.load(value.rules); refreshFormat(); renderSetup();
    }, enter: () => { node.hidden = false; if (!tug) renderSetup(); renderRound(); }, leave: (pauseOnly = false) => {
    styleDialog.close(); closePlayerEditor(); leaveFullscreen(); resetInput(); if (pauseOnly) { active.forEach(l => l.session.pause()); renderRound(); } else if (!round.hidden) finishRound(); store.flush(); node.hidden = true;
  }, dispose: () => {
    if (disposed) return; disposed = true; surfaceResize.disconnect(); styleDialog.close(); closePlayerEditor(); setupDog.dispose(); leaveFullscreen(); clearInterval(timer); active.forEach(l => { l.feedback.clear(); l.dog.dispose(); });
    document.removeEventListener('keydown',keydown); document.removeEventListener('keyup',keyup);
    document.removeEventListener('visibilitychange',visibility); document.removeEventListener('fullscreenchange',fullscreenChanged);
    window.removeEventListener('blur',resetInput); window.removeEventListener('resize',resize);
    window.visualViewport?.removeEventListener('resize',resize); screen.orientation?.removeEventListener('change',resize);
    window.removeEventListener('orientationchange',resize);
  } };
}
