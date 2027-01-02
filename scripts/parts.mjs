// The parts of tUno, in words a teacher or student would use, and the files each one is made of. Every browser check
// names the parts it tests in browser-checks.mjs, the most important one first. `quick` and `smart` both choose with this.
//
// `files`   belong to the part, and other parts may use them too.
// `own`     are used by this part alone, so a change to them does not need every check of the app around it.
// `rehearsed` marks what the class rehearsals test, so it needs no browser check.
// `shared`  marks a piece that many screens use. If no check tests it directly, `quick` says so and samples nothing.
import { matchesGlob } from 'node:path';

const notes = 'src/apps/tunotes', rhythm = 'src/apps/rhythm-walk', craft = 'src/apps/rhythm-craft', official = 'src/official/shared/ui';

export const parts = {
  // Games and modes in tuNotes
  'tug': { name: 'Chromatic Tug', files: [`${notes}/ui/{chromatic-tug,tug-}*`, `${notes}/domain/tug-*`, `${notes}/ui/string-region.ts`, `${official}/{tug-pose,percy-tug,percy-wrestle}*`] },
  'yard-guard': { name: 'Yard Guard', own: [`${notes}/**/yard-guard*`, `${notes}/persistence/yard-best.ts`], files: [`${notes}/yard-sharing.ts`, `${notes}/engine/yard-expansion.ts`, `${official}/**/guard*`, 'src/official/apps/tunotes/**'] },
  'yard-sweeper': { name: 'Yard Sweeper', own: [`${notes}/**/yard-sweeper*`] },
  'hot-dog': { name: 'Hot Dog', own: [`${notes}/**/*hot-dog*`], files: [`${notes}/engine/doghouse.ts`] },
  'mutt-merge': { name: 'Mutt Merge', own: [`${notes}/**/double-whole*`] },
  'uno-says': { name: 'Uno Says', own: [`${notes}/**/memory*`] },
  'play-time': { name: 'Play Time and its game screens', files: [`${notes}/ui/{game-stand,arcade-,pause,play-surface,catalog-icons}*`, `${notes}/arcade-sharing.ts`, 'src/shared/ui/arcade-artwork*', `${official}/arcade-badges.ts`] },
  'notes-practice': { name: 'Practice', files: [`${notes}/ui/{practice-view,auto-,note-preview,notes-uno}*`, `${notes}/engine/{practice,adaptive,auto-every,preview,progress}.ts`] },
  'challenge': { name: 'Challenge', files: [`${notes}/ui/challenge-*`, `${notes}/engine/challenge.ts`] },
  'multiplayer': { name: 'Playing together on one device', own: [`${notes}/**/*multiplayer*`] },
  'results': { name: 'Results and what to try next', files: [`${notes}/ui/{results,result-,round-outro,outro-score,end-run}*`, `${notes}/engine/{round-outro,next-round,invitation}.ts`] },
  // The rest of tuNotes
  'notes-setup': { name: 'tuNotes setup', files: [`${notes}/ui/{setup,activity-setup,start-input-control}*`, `${notes}/mode-selectors.css`] },
  'notes-screen': { name: 'The tuNotes screen', files: [`${notes}/{main.ts,index.html,styles.css,workspace.css,appearance.css,music-stand.css}`] },
  'range-picker': { name: 'Choosing notes', files: [`${notes}/ui/{range-,custom-,preset-picker,key-signature-control}*`, `${notes}/domain/{presets,catalog-history,collection,saved-range}.ts`] },
  'answers': { name: 'Answering and feedback', files: [`${notes}/ui/{answers,answer-feedback,keyboard-answers,note-entry}*`, `${notes}/domain/{answer-layout,keyboard-guidance,enharmonic,input}.ts`] },
  'playability': { name: 'Whether notes can be played', files: [`${notes}/domain/playability.ts`] },
  'staff': { name: 'The music staff in tuNotes', files: [`${notes}/ui/{staff,explorer-staff,warm-up-staff}.ts`, `${notes}/domain/notation.ts`] },
  'solfege': { name: 'Solfège', own: [`${notes}/**/*solfege*`] },
  'notes-microphone': { name: 'The microphone in tuNotes', files: [`${notes}/ui/{microphone-input,mic-gap,note-player}.ts`, `${notes}/engine/microphone.ts`] },
  'explorer': { name: 'Fingering Explorer', files: [`${notes}/ui/{brass-explorer,explorer-,fingering-explorer}*`] },
  'warm-up': { name: 'The fingering warm-up', files: [`${notes}/**/{fingering-warm-up,string-warm-up,warm-up-}*`] },
  'trombone': { name: 'Trombone slide', own: [`${notes}/**/*{slide,trombone}*`], files: [`${notes}/**/partial-*`, `${notes}/domain/brass-series.ts`] },
  'notes-saving': { name: 'Saving in tuNotes', files: [`${notes}/persistence/{database,store,session,operations,unread,legacy-}*`, `${notes}/ui/saving-notice.ts`, `${notes}/domain/unknown-format.ts`] },
  // Uno234 and Rhythm Craft
  'counting': { name: 'Counting in Uno234', own: [`${rhythm}/**/*{counting,writing}*`, 'src/apps/count-writing/**', 'src/music/counting/**'] },
  'perform': { name: 'Perform in Uno234', files: [`${rhythm}/{performance,transport,pad-take,capture,play-policy,timeline,timing,alignment,evaluation,evidence,assessment,results,microphone}*`, 'src/shared/audio/attacks/**', `${official}/{drummer,snare}*`] },
  'sound-delay': { name: 'Sound delay in Uno234', files: [`${rhythm}/{offset,take-offset,calibration}.ts`] },
  'dig': { name: 'Digging up a rhythm level', files: [`${rhythm}/dig/**`, `${official}/dig/**`] },
  'rhythm-levels': { name: 'Rhythm levels', files: [`${rhythm}/shared/{preset-picker,settings,generation,teaching-presets,exercise-dialog}*`] },
  'rhythm-notation': { name: 'Rhythm notation', files: [`${rhythm}/shared/{notation,figures,meter}*`] },
  'rhythm-invitation': { name: 'Invitations in Uno234', files: [`${rhythm}/{invitation,rewards}.ts`] },
  'rhythm-screen': { name: 'The Uno234 screen', files: [`${rhythm}/{main.ts,index.html,styles.css,workspace.css,appearance.css,activity.ts,help.ts,practice-dialogs.ts}`] },
  'craft-build': { name: 'Building in Rhythm Craft', files: [`${craft}/{view,entry,crafting,workshop,blueprint,generator,model,validator,symbols,staff,config,rewards,workspace-state,styles}.*`, `${craft}/art/**`, 'src/official/apps/rhythm-craft/**', `${official}/**/foreman*`, `${official}/hard-hat.ts`] },
  'craft-listen': { name: 'Listen First in Rhythm Craft', files: [`${craft}/listen*`] },
  'craft-melody': { name: 'Melodies in Rhythm Craft', files: [`${craft}/melody*`] },
  'craft-perform': { name: 'Perform in Rhythm Craft', files: [`${craft}/perform*`] },
  'craft-sound': { name: 'Rhythm Craft sound', files: [`${craft}/playback.ts`] },
  // Show & Tail
  'board-timer': { name: 'The Show & Tail timer', files: ['src/board/{clock.css,digits.ts,alarm.ts,widgets.ts}'] },
  'board-noise': { name: 'The noise meter', files: ['src/board/noise*'] },
  'board-tuner': { name: 'The tuner in Show & Tail', files: ['src/board/tuner.ts'] },
  'board-buddies': { name: 'Buddies in Show & Tail', files: ['src/board/{cast,faces,turns,yard}*'] },
  'board-ticket': { name: 'Entry Ticket', files: ['src/board/ticket*'] },
  'board-resources': { name: 'Links and files in Show & Tail', files: ['src/board/resource*'] },
  'board-layout': { name: 'Arranging Show & Tail', files: ['src/board/{arrange,edges,geometry,layers,snap,windows,drawing,paper}.ts'] },
  'board-saving': { name: 'Saving Show & Tail', files: ['src/board/{storage,model,workspaces}.ts'] },
  'board-screen': { name: 'The Show & Tail screen', files: ['src/board/{main,classroom,dock,foot,menu,message,rich-text,paste,library,picker,idle,music,mute,solo,stamps,stamp-paths,styles,ui,welcome}.*'] },
  // Tuner, Tone and UnoMet
  'tuner': { name: 'The Tuner', files: ['src/ui/tuner/**', 'src/ui/views/tuner.ts', 'src/practice/{pitch-display,tuner-animation,feedback}.ts', 'src/audio/detector.ts', 'src/shared/audio/detector.ts', 'src/official/ui/tuner-art.ts'] },
  'tone': { name: 'Tone', files: ['src/ui/views/tone.ts', 'src/shared/audio/{tone,struck}.ts'] },
  'metronome': { name: 'UnoMet', files: ['src/ui/views/metronome.ts', 'src/ui/{tempo,pet-tempo}.ts', 'src/audio/{metronome,click}*', 'src/shared/audio/click*', 'src/shared/ui/tempo-badge*', 'src/official/ui/beat-dog.ts'] },
  'tools-screen': { name: 'The screen around the Tuner, Tone and UnoMet', files: ['src/{main.ts,index.html,styles.css}', 'src/ui/{app,settings,components,buddy-head}.ts', 'src/ui/{mobile-tools,tool-label,practice-art}*', 'src/practice/{state,preferences,sharing}.ts', 'src/official/ui/companion.css', 'src/audio/controller.ts'] },
  // The site around the tools
  'home': { name: 'The home page', files: ['src/site/{index.html,main.ts,styles.css,classic.css,yard.css,404.html,_headers,_redirects}', 'src/official/site/**', `${official}/home-buddy.ts`] },
  'resources': { name: 'Resources', files: ['src/site/{resources,packet}*', 'src/official/resources/**'] },
  'worksheets': { name: 'Worksheets', own: ['src/worksheets/**'] },
  'lessons': { name: 'Lessons', files: ['src/watch/lessons/**', 'src/site/learn.*', 'src/shared/lesson.ts', 'src/watch/frame/**'] },
  'journeys': { name: 'Journeys', files: ['src/watch/journeys/**', 'src/watch/frame/**'] },
  'watch': { name: 'Watch', files: ['src/watch/*', 'src/watch/frame/**', 'src/official/watch/**'] },
  'mic-lab': { name: 'The microphone lab', own: ['src/labs/mic/**'] },
  'offline': { name: 'Working offline and updating', files: ['src/distribution/**', 'src/site/sw.js'] },
  'brand': { name: 'Names and editions', files: ['src/shared/brand/**'] },
  'class-mode': { name: 'Class Mode', rehearsed: true, files: ['src/shared/classroom/**', `${rhythm}/classroom*`, `${notes}/class-prompt.ts`, `${notes}/ui/{class-note,class-range,class-round,class-views,class-warmup,roster-icon}*`, `${notes}/persistence/class-range.ts`, `${notes}/engine/waiting-practice.ts`] },
  // Pieces that many screens share
  'controls': { name: 'Shared buttons and menus', shared: true, files: ['src/shared/ui/{components.ts,controls.css}', 'src/tokens.css'] },
  'themes': { name: 'Themes and colors', shared: true, files: ['src/shared/theme/{assets,control,registry,state,classic,music,themes}.*', 'src/official/shared/theme/**'] },
  'fonts': { name: 'Fonts', shared: true, files: ['src/shared/ui/fonts.css', 'src/assets/fonts/**'] },
  'frame': { name: 'The header, footer and menus around every screen', shared: true, files: ['src/shared/ui/{activity-frame,app-header,app-footer,area-navigation,shell,information,go-back,display-link,tuno-routes,feedback,license-texts,input-workspace}.*'] },
  'sharing': { name: 'Share links', shared: true, files: ['src/shared/sharing/**', `${notes}/sharing.ts`, `${rhythm}/sharing.ts`, `${craft}/sharing.ts`] },
  'fingering-pads': { name: 'Fingering pads', shared: true, files: ['src/shared/input/{finger,hand-,held-,string-,touch-,valve-}*', `${notes}/domain/{fingering,string-}*`] },
  'piano-keys': { name: 'Piano keys', shared: true, files: ['src/shared/input/piano-keyboard.*', `${notes}/ui/arcade-keys.ts`] },
  'buddies': { name: 'The buddies', shared: true, files: [`${official}/{buddies,buddy-pose,classic}.ts`, `${official}/{daisy,ollie,percy,trooper,squirrels,storybook}/**`, `${official}/classic-pack/*`, `${official}/{percy-,squirrel-,sneak,sit-pretty,signature}*`, 'src/shared/theme/buddy.ts', 'src/shared/ui/dog-artwork.ts'] },
  'uno': { name: 'Uno', shared: true, files: ['src/shared/ui/uno*', `${official}/{uno,expectant-}*`, `${official}/uno*/**`] },
  'celebrations': { name: 'Super toasts', shared: true, files: ['src/shared/ui/celebration.*', `${official}/classic-pack/toasts/**`] },
  'sound': { name: 'Shared sound', shared: true, files: ['src/shared/audio/{mix,microphone}.ts'] },
  'music-rules': { name: 'Shared music rules', shared: true, files: ['src/music/*'] },
};

const match = (file, patterns = []) => patterns.some(pattern => matchesGlob(file, pattern));

/** The parts a file belongs to. */
export const partsOf = (file, list = parts) => Object.keys(list).filter(id => match(file, list[id].own) || match(file, list[id].files));
/** Whether only the parts that claim a file use it. */
export const isOwnFile = (file, list = parts) => Object.values(list).some(part => match(file, part.own));

/**
 * What the list says about a change. `checks` are the browser checks that test the changed parts, taking turns so that
 * every part gets its most important one first, and starting with the part that changed most. `untested` parts have no
 * check of their own, and `unlisted` files belong to no part.
 */
export function claimsFor(files, entries, list = parts) {
  const changed = new Map(), unlisted = [];
  for (const file of files) {
    const ids = partsOf(file, list);
    if (!ids.length) unlisted.push(file);
    for (const id of ids) changed.set(id, (changed.get(id) ?? 0) + 1);
  }
  const ids = [...changed].sort(([, a], [, b]) => b - a).map(([id]) => id);
  const queues = ids.map(id => entries.filter(entry => entry.parts?.includes(id))
    .sort((a, b) => a.parts.indexOf(id) - b.parts.indexOf(id)).map(entry => entry.file));
  const checks = new Set();
  for (let turn = 0; queues.some(queue => turn < queue.length); turn++) for (const queue of queues) if (queue[turn]) checks.add(queue[turn]);
  return { parts: ids, checks: [...checks], untested: ids.filter((_, i) => !queues[i].length), unlisted };
}

/** Every pattern must still find a file, and every check must name parts that exist. */
export function validateParts(entries, files, list = parts) {
  for (const [id, part] of Object.entries(list)) {
    for (const pattern of [...part.own ?? [], ...part.files ?? []]) {
      if (!files.some(file => matchesGlob(file, pattern))) throw Error(`Part ${id} lists files that do not exist: ${pattern}`);
    }
    if (!part.shared && !part.rehearsed && !entries.some(entry => entry.parts?.includes(id))) throw Error(`No browser check names the part ${id}`);
  }
  for (const entry of entries) {
    if (entry.status !== 'active') continue;
    if (!entry.parts?.length) throw Error(`Name the parts that ${entry.file} tests (see scripts/parts.mjs)`);
    for (const id of entry.parts) if (!list[id]) throw Error(`${entry.file} names an unknown part: ${id}`);
  }
}
