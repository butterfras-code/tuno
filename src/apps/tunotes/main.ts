import { names as brandNames } from '../../shared/brand/names.ts';
import { setClassActivity, needsRefresh } from '../../shared/classroom/suite.ts';
import { startWithClass } from '../../shared/classroom/suite-start.ts';
import { activeRoom, reportStudentStatus } from '../../shared/classroom/connection.ts';
import { arcadeAdapters, type GameNotes } from './arcade-sharing.ts';
import { isNotesArcadeActivity, classActivities, type ClassActivity } from '../../shared/classroom/activities.ts';
import { captureYardRange, yardAdapter } from './yard-sharing.ts';
import { chooseClassRange, personalRange } from './ui/class-range.ts';
import { readActivityLink, receivedUrl, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { shareControl, sharedActivityNotice } from '../../shared/sharing/share-control.ts';
import { lessonHost } from '../../shared/lesson.ts';
import { rangeSpan } from './domain/presets.ts';
import { linkedInstrument, linkedSentence, notesAdapter, withSentence, resolveSharedPreset, validateRange } from './sharing.ts';
import type { ActivityLink } from '../../shared/sharing/activity-link.ts';
import type { NotesActivity, RangeSelection } from './sharing.ts';
import { createAppFooter } from '../../shared/ui/app-footer.ts';
import { addActivityShare } from '../../shared/ui/shell.ts';
import { createAppHeader } from '../../shared/ui/app-header.ts';
import '../../shared/ui/controls.css';
import './styles.css';
import './ui/range-picker.css';
import './ui/pause.css';
import './workspace.css';
import './mode-selectors.css';
import './multiplayer-toolbar.css';
import { mountLandscape } from '../../official/site/landscape.ts';
import './appearance.css';
import '../../shared/input/hand-dock.css';
import '../../shared/input/hand-stage.css';
import '../../shared/ui/celebration.css';
import './ui/chromatic-tug.css';
import './ui/round-outro.css';
import './ui/class-hot-dog.css';
import './ui/double-whole.css';
import './ui/fingering-warm-up.css';
import './ui/game-stand.css';
import './ui/hot-dog.css';
import './ui/memory.css';
import './ui/yard-guard.css';
import './ui/yard-sweeper.css';
import './music-stand.css';
import './ui/zoomies.css';
import { el } from '../../shared/ui/components.ts';
import { practiceView } from './ui/practice-view.ts';
import { tugParts } from './ui/tug-parts.ts';
import { multiplayerView } from './ui/multiplayer-view.ts';
import { playSurface } from './ui/play-surface.ts';
import { goBack } from '../../shared/ui/go-back.ts';
import { onUnmount } from '../../shared/ui/unmount.ts';
import { prepareOffline } from '../../distribution/offline.ts';
import { tunotes } from '../../distribution/identity.ts';
import { connectNotesStore } from './persistence/session.ts';
import type { NotesSession } from './persistence/session.ts';
import { savingNotice } from './ui/saving-notice.ts';

export async function mountNotes(root: HTMLElement, linked: ActivityLink<NotesActivity> = {kind:'none'}) {
  const mountingRoom = activeRoom(), mountingRound = mountingRoom?.state?.round;
  if (linked.kind === 'error') { root.append(sharedActivityNotice(linked,notesAdapter)); return () => {}; }
  let session: NotesSession | undefined;
  let unloading = false;
  const arcadeParam = new URLSearchParams(location.search).get('game');
  if (arcadeParam === 'fingering-explorer' && !mountingRound) {
    const { mountExplorer } = await import('./ui/fingering-explorer.ts');
    return root.isConnected ? mountExplorer(root) : () => {};
  }
  // The setup is drawn once, with Tug in it. Fetch it now, so the older setup never shows first and then jumps.
  const zoomies = arcadeParam === 'zoomies' && !mountingRoom && linked.kind === 'none';
  const tugSetup = CHROMATIC_TUG_OPEN && (!arcadeParam || zoomies) ? tugParts().catch(console.error) : undefined;
  const arcadeLoad = isNotesArcadeActivity(arcadeParam ?? '') ? import('./ui/arcade-games.ts') : undefined;
  arcadeLoad?.catch(() => {});
  const suspend = () => { unloading = true; void session?.store.flush(); };
  window.addEventListener('pagehide', suspend);
  document.addEventListener('freeze', suspend);
  let storage: Storage | undefined;
  let locks: LockManager | undefined;
  try { storage = window.localStorage; locks = navigator.locks; } catch { /* Safe memory-only fallback. */ }
  session = await connectNotesStore(storage, locks);
  if (!root.isConnected || mountingRoom?.role !== 'teacher' && mountingRoom && (mountingRoom.ended || mountingRoom.state?.round !== mountingRound)) {
    session.close(); window.removeEventListener('pagehide', suspend); document.removeEventListener('freeze', suspend);
    return () => {};
  }
  const home = el('main', 'notes-home');
  home.id = 'home';
  home.tabIndex = -1;
  const offline = el('p');
  offline.id = 'offline-status';
  prepareOffline(offline, tunotes);
  const footer = createAppFooter({ app: tunotes, status: offline });
  const cleanup = (disposeView: () => void) => {
    const dispose = () => {
      disposeView(); session.close();
      window.removeEventListener('pagehide', suspend); document.removeEventListener('freeze', suspend);
    };
    const stopWatching = onUnmount(home, dispose);
    return () => { stopWatching(); dispose(); home.remove(); };
  };
  let cancelledMount = false;
  const cancelled = () => {
    if (cancelledMount) return true;
    if (!mountingRoom || mountingRoom.role === 'teacher' || !mountingRoom.ended && mountingRoom.state?.round === mountingRound) return false;
    cancelledMount = true;
    home.remove(); session.close();
    window.removeEventListener('pagehide', suspend); document.removeEventListener('freeze', suspend);
    return true;
  };
  const loadChunk = async <T>(promise: Promise<T>): Promise<T | undefined> => {
    try { return await promise; }
    catch (error) {
      if (!unloading && !cancelled()) {
        console.error(error);
        needsRefresh(root, 'This activity didn’t open. Refresh to try again.');
      }
      session?.close();
      window.removeEventListener('pagehide', suspend);
      document.removeEventListener('freeze', suspend);
      return undefined;
    }
  };
  const arcade = arcadeParam;
  const room = activeRoom();
  const mode = room && room.role !== 'teacher' ? room.state?.classMode : undefined;
  if (room?.role === 'projector' && room.state?.classMode?.prompt) {
    const classViews = await loadChunk(import('./ui/class-views.ts'));
    if (!classViews || cancelled()) return () => {};
    root.append(home);
    return cleanup(classViews.classRound(home,room));
  }
  if (mode?.mode === 'lobby' && new URLSearchParams(location.search).has('warmup')) {
    const classViews = await loadChunk(import('./ui/class-views.ts'));
    if (!classViews || cancelled()) return () => {};
    root.append(home);
    return cleanup(classViews.mountClassWarmup(home, session.store, () => !!room?.state?.classMode?.paused));
  }
  async function studentRange(name: string, written = false) {
    let range = personalRange(session!.store, written);
    if (!range) {
      reportStudentStatus('choosing-range', mountingRound);
      root.append(home);
      range = await new Promise<RangeSelection>(resolve => home.append(chooseClassRange(session!.store,'Open '+name,resolve,!!mode?.collective,written)));
    }
    return range;
  }
  async function launchRange(assigned: RangeSelection, name: string) {
    if (room?.role === 'projector' || mode?.rangePolicy !== 'personal') return validateRange(assigned,false,undefined,true);
    const range = await studentRange(name,true);
    return {...range,adaptive:assigned.adaptive,showKeySignature:assigned.showKeySignature};
  }
  if (mode?.relay && room) {
    document.title = `Class ${brandNames.relay}`;
    let range = mode.relay.range;
    if (room.role === 'student' && !range && mode.relay.phase === 'ready') {
      if (mode.rangePolicy === 'assigned') range = arcadeAdapters['hot-dog'].validate(mode.arcade).seats[0];
      else {
        const personal = await Promise.race([
          studentRange(brandNames.relay),
          new Promise<undefined>(resolve => {
            const stop = room.subscribe(event => {
              if (event.kind === 'state' && event.state.classMode?.relay?.phase !== 'ready') {
                queueMicrotask(stop);
                resolve(undefined);
              }
            });
          }),
        ]);
        if (personal) range = { source: personal.source, notes: personal.pool, input: 'names' };
      }
    }
    if (cancelled()) return () => {};
    const classViews = await loadChunk(import('./ui/class-views.ts'));
    if (!classViews || cancelled()) return () => {};
    root.append(home);
    const dispose = classViews.classHotDog(home, room, range);
    home.append(footer);
    return cleanup(dispose);
  }
  if ((mode?.mode === 'practice' || mode?.mode === 'challenge') && mode.notes) {
    const name = mode.mode === 'practice' ? `${brandNames.tunotes} Practice` : `${brandNames.tunotes} Challenge`;
    const range = await launchRange(mode.notes.ranges[0]!,name);
    if (cancelled()) return () => {};
    if (mode.collective && room) {
      const classViews = await loadChunk(import('./ui/class-views.ts'));
      if (!classViews || cancelled()) return () => {};
      root.append(home);
      const dispose = classViews.classRound(home,room,range);
      home.append(footer);
      return cleanup(dispose);
    }
    const classViews = await loadChunk(import('./ui/class-views.ts'));
    if (!classViews || cancelled()) return () => {};
    const { classNoteReference } = classViews;
    const practice = practiceView(session.store,true);
    practice.setActivity(mode.mode);
    practice.loadActivity({...mode.notes, ...(room?.role === 'projector' ? {intro: false} : {}), ranges:[range]});
    if (room?.role === 'student') practice.classAssignment(mode.rangePolicy === 'assigned');
    document.title = name;
    const workspace = el('div','notes-workspace'), section = el('section');
    const source = el('div','notes-workspace-header',(room?.role === 'projector' || mode.rangePolicy === 'assigned' ? 'Teacher’s range' : 'Your range') + ' · ' + range.source.name + ' · ' + rangeSpan(range.source,range.pool));
    source.append(classNoteReference(() => practice.currentRange() ?? range));
    section.append(practice.node);
    workspace.append(source,section);
    home.replaceChildren(createAppHeader(name,''),workspace,footer);
    root.append(home);
    const stopFitting = playSurface(home,practice.options,practice.dock);
    window.addEventListener('class-pause',practice.pauseClass);
    window.addEventListener('class-resume',practice.resumeClass);
    if (room?.role === 'projector') await practice.startWarmup();
    if (room?.state?.classMode?.paused) practice.pauseClass();
    return cleanup(()=>{
      stopFitting();
      window.removeEventListener('class-pause',practice.pauseClass);
      window.removeEventListener('class-resume',practice.resumeClass);
      practice.dispose();
    });
  }
  if (isNotesArcadeActivity(arcade)) {
    const {name,path} = classActivities[arcade];
    document.title = name + ` · ${brandNames.arcade}`;
    const header = createAppHeader(name, arcade === 'yard-sweeper' ? 'Watch your step!' : '');
    const store = session.store;
    type GameView = { node: HTMLElement; beforeLeave: (leave: () => void) => void; dispose: () => void; endDemo?: () => void };
    async function open<T>(id: ClassActivity, adapter: ActivityAdapter<T>,
      create: (settings?: T) => GameView & {capture: () => T},
      personalize?: (settings: T, range: RangeSelection) => T) {
      const shared = await readActivityLink(location.href,adapter);
      if (shared.kind !== 'none') header.append(sharedActivityNotice(shared,adapter,path));
      if (shared.kind === 'error') return;
      let settings = shared.kind === 'loaded' ? shared.value : undefined;
      if (mode?.mode === id) {
        settings = adapter.validate(id === 'yard-guard' ? mode.yard : mode.arcade);
        if (room?.role !== 'projector' && mode.rangePolicy === 'personal' && personalize)
          settings = personalize(settings,await studentRange(name));
      }
      if (settings) store.beginSharedSession();
      if (cancelled()) return;
      const game = create(settings);
      setClassActivity(id,game.capture, { host: game.node, endDemo: game.endDemo, demo: () => game.node.querySelector<HTMLButtonElement>('.start-split-main')?.click() });
      addActivityShare(header, shareControl(adapter,game.capture));
      return game;
    }
    function personalNotes(notes: GameNotes, range: RangeSelection): GameNotes {
      return {...notes,source:range.source,notes:range.pool};
    }
    let game: GameView | undefined;
    if (arcade && isNotesArcadeActivity(arcade)) {
      const games = await loadChunk(arcadeLoad ?? import('./ui/arcade-games.ts'));
      if (!games || cancelled()) return () => {};
      switch (arcade) {
        case 'memory': {
          game = await open(arcade,arcadeAdapters.memory,s => games.memoryView(store,s),
            (s,r) => ({...s,range:personalNotes(s.range,r)}));
          break;
        }
        case 'hot-dog': {
          game = await open(arcade,arcadeAdapters[arcade],s => games.hotDogView(store,s),
            (s,r) => ({...s,seats:s.seats.map(seat => ({...personalNotes(seat,r),instrument:r.source.instrument ?? ''}))}));
          break;
        }
        case 'yard-guard': {
          game = await open(arcade,yardAdapter,s => games.yardGuardView(store,s),
            (s,r) => ({...s, range: s.expansionModel
              ? captureYardRange(resolveSharedPreset(r.source,true),s.input,s.range.adaptive,s.range.showKeySignature)
              : {...r,adaptive:s.range.adaptive,showKeySignature:s.range.showKeySignature}}));
          break;
        }
        case 'mutt-merge': {
          game = await open(arcade,arcadeAdapters[arcade],games.doubleWholeView);
          break;
        }
        case 'yard-sweeper': {
          game = await open(arcade,arcadeAdapters[arcade],games.yardSweeperView);
          break;
        }
      }
    }
    if (cancelled()) { game?.dispose(); return () => {}; }
    if (!game) { home.replaceChildren(header,footer); root.append(home); return cleanup(()=>{}); }
    const activeGame = game;
    const navigation = header.querySelector('.shell-bar') ?? document.querySelector('.suite-toolbar .shell-bar');
    navigation?.querySelectorAll<HTMLAnchorElement>('.shell-link, .shell-area').forEach(back => back.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // The game asks first. Only then may Back do what it does.
      event.stopImmediatePropagation();
      activeGame.beforeLeave(() => { if (!back.classList.contains('shell-back') || !goBack(back.href)) location.assign(back.href); });
    }, { capture: true }));
    home.replaceChildren(header, game.node, footer);
    root.append(home);
    mountLandscape(header);
    return cleanup(game.dispose);
  }
  if (tugSetup) { await tugSetup; if (cancelled()) return () => {}; }
  if (zoomies) document.title = brandNames.zoomies + ' · ' + brandNames.arcade;
  const header = zoomies ? createAppHeader(brandNames.zoomies, 'Race three buddies in 60 seconds.')
    : createAppHeader(brandNames.tunotes, 'Read Notes with a friend.');
  const workspace = el('div', 'notes-workspace');
  const workspaceHeader = el('div', 'notes-workspace-header');
  /** Someone made this setup out of the sentence, so they get it back as a sentence. */
  const sentence = linked.kind === 'loaded' && linked.value.mode === 'practice' ? linkedSentence(location.href) : undefined;
  const practice = practiceView(session.store, linked.kind === 'loaded', false, () => links[0]!.click(), !!sentence, zoomies);
  const saving = savingNotice(session.store);
  header.append(saving.node);
  const practicePanel = el('section'); practicePanel.append(practice.node);
  const challenge = el('section','notes-challenge'); challenge.hidden = true;
  const multiplayerPanel = el('section'); multiplayerPanel.hidden = true;
  let multiplayer: ReturnType<typeof multiplayerView> | undefined;
  const navigation = el('nav','focus-navigation'); navigation.setAttribute('aria-label',`${brandNames.tunotes} modes`);
  const views = [practicePanel,challenge,multiplayerPanel,practice.options];
  let current = 0;
  let selection = 0;
  let activityIndex = 0;
  function updateClassAction() {
    if (zoomies) return;
    setClassActivity(current === 0 ? 'practice' : current === 1 ? 'challenge' : null, practice.captureActivity, { host: workspace, demo: practice.startDemo, endDemo: practice.endDemo, commit: practice.rememberClassSetup });
  }
  updateClassAction();
  const ensureMultiplayer = () => {
    if (!multiplayer) {
      const seed = CHROMATIC_TUG_OPEN && linked.kind === 'none' && !room ? practice.multiplayerSeed() : undefined;
      multiplayer = multiplayerView(practice.store, seed);
      multiplayerPanel.append(multiplayer.node);
    }
    return multiplayer;
  };
  const links = ['Practice','Challenge','Multi Player','Options'].map((label,index) => {
    const control = el('button','control',label); control.type = 'button';
    views[index]!.id = `notes-${label.toLowerCase().replaceAll(' ','-')}`;
    control.setAttribute('aria-controls',views[index]!.id); control.setAttribute('aria-pressed',String(index === 0));
    const activate = () => {
      if (control.getAttribute('aria-pressed') === 'true') return;
      if (current === 2) multiplayer?.leave(index === 3);
      else practice.leave();
      if (index < 2) { practice.setActivity(index === 1 ? 'challenge' : 'practice'); views[index]!.append(practice.node); }
      if (index < 2 || index === 3) practice.enter();
      practice.node.hidden = index >= 2;
      views.forEach((view,i) => { view.hidden = i !== index; links[i]!.setAttribute('aria-pressed',String(i === index)); });
      if (index === 2) ensureMultiplayer().enter();
      current = index;
      updateClassAction();
      if (index !== 3) activityIndex = index;
    };
    control.addEventListener('click', () => {
      const own = ++selection;
      if (index === 3) void session.store.refresh().then(() => { if (selection === own) activate(); });
      else activate();
    });
    navigation.append(control); return control;
  });
  if (zoomies) {
    links[1]!.textContent = brandNames.zoomies;
    links[2]!.hidden = true;
    links[1]!.click();
  }
  workspaceHeader.append(navigation,practice.roundBar);
  if (!zoomies) addActivityShare(header, shareControl(notesAdapter,() => activityIndex === 2 && multiplayer ? multiplayer.captureActivity() : practice.captureActivity()));
  const fullscreen = el('button','control notes-fullscreen','Enter fullscreen'); fullscreen.type = 'button';
  fullscreen.hidden = true;
  const fullscreenStatus = el('p','fullscreen-status'); fullscreenStatus.setAttribute('role','status');
  fullscreen.addEventListener('click',async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      fullscreenStatus.textContent = '';
    } catch { fullscreenStatus.textContent = 'Fullscreen is unavailable in this browser.'; }
  });
  const updateFullscreen = () => { fullscreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen'; };
  document.addEventListener('fullscreenchange',updateFullscreen);
  workspaceHeader.append(fullscreen,fullscreenStatus);
  workspace.append(workspaceHeader, ...views);
  workspaceHeader.prepend(sharedActivityNotice(linked,notesAdapter,undefined,sentence && 'Your sentence'));
  home.append(header, workspace, footer);
  if (linked.kind === 'loaded') {
    const value = linked.value;
    if (value.mode === 'multiplayer') {
      links[2]!.click();
      ensureMultiplayer().loadActivity(value);
    } else {
      if (value.mode === 'challenge') links[1]!.click();
      practice.loadActivity(value);
      const instrument = sentence ?? (value.solfege ? undefined : linkedInstrument(location.href));
      if (instrument) practice.applyInput(instrument);
    }
  }
  const lesson = lessonHost();
  if (lesson) {
    lesson.setup = async () => withSentence(await receivedUrl(location.href,notesAdapter,practice.captureActivity()),practice.answerMethod());
    lesson.back = () => { links[0]!.click(); practice.endDemo(); };
  }
  root.append(home);
  mountLandscape(header);
  const stopFitting = playSurface(home,practice.options,practice.dock);
  return cleanup(() => {
    stopFitting(); document.removeEventListener('fullscreenchange',updateFullscreen);
    practice.dispose(); multiplayer?.dispose(); saving.dispose();
  });
}
startWithClass(async ()=>{
  const game = new URLSearchParams(location.search).get('game') ?? '';
  const arcade = game === 'fingering-explorer' || isNotesArcadeActivity(game);
  await mountNotes(document.querySelector<HTMLElement>('#app')!,arcade ? {kind:'none'} : await readActivityLink(location.href,notesAdapter));
});
