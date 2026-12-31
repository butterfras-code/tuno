import { initTheme } from '../shared/theme/state.ts';
import { classEntry } from '../shared/classroom/suite.ts';
import { startWithClass } from '../shared/classroom/suite-start.ts';
import { activeRoom } from '../shared/classroom/connection.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { initialRhythms, noteChooser, rhythmChooser, rhythmSummary } from './pickers.ts';
import './style.css';
import { clefs, defaultPreset } from '../apps/tunotes/domain/presets.ts';
import { keyNames, spelling, type SpelledPitch } from '../apps/tunotes/domain/notation.ts';
import { ShuffledBag } from '../apps/tunotes/engine/practice.ts';
import { generateExercise, type GenerationSettings } from '../apps/rhythm-walk/shared/generation.ts';
import { meters } from '../apps/rhythm-walk/shared/meter.ts';
import { defaultCountingPreferences } from '../music/counting/preferences.ts';
import type { RhythmScore } from '../music/score.ts';
import { movableReady } from '../apps/tunotes/domain/solfege.ts';
import { notes, rhythms, manuscript, type NoteOptions, type Paper } from './engraving.ts';
import { sheet, type Layout } from './layout.ts';
import { partPicker, type Part } from './parts.ts';
import { download } from './pdf.ts';

const element = (id:string) => document.getElementById(id)!;
const select = (id:string) => element(id) as HTMLSelectElement;
const input = (id:string) => element(id) as HTMLInputElement;
const checked = (id:string) => input(id).checked;
const value = (id:string) => input(id).value;
const option = (id:string, text:string, key=text) => select(id).add(new Option(text,key));
initTheme();
const header = document.querySelector('header')!;
startWithClass(() => {
  const main = document.querySelector('main')!;
  if (activeRoom()) return;
  main.before(shellBar('Worksheets', classEntry()));
  main.after(createAppFooter());
});
mountLandscape(header);

let preset = defaultPreset, signature = true;
let generation: GenerationSettings = initialRhythms(), counting = defaultCountingPreferences;
option('clef','No clef','none');
for (const clef of clefs) option('clef',clef[0]!.toUpperCase()+clef.slice(1),clef);
option('clef','Grand staff','grand');
option('clef','Percussion','percussion');
option('time','None','none');
for (const m of meters) option('time',m);
for (const key of keyNames) option('key',key==='C'?'None':key,key);
for(let n=1;n<=8;n++) option('bars',n===1?'1 measure':n+' measures',String(n));

const paperPresets = [
  ['treble',6,11,58], ['treble',10,7,31], ['treble',14,5,21], ['grand',5,6,34], ['none',10,7,31],
] as const;
function applyPaper(index:number) {
  const settings = paperPresets[index]!;
  ['clef','systems','size','spacing'].forEach((id,i)=>input(id).value=String(settings[i]));
  select('key').value='C'; select('time').value='none'; select('bars').value='0';
}
applyPaper(1);

let type: Layout['type'] = 'notes';
const headings: Partial<Record<Layout['type'],string>> = {};
function suggestion() {
  if (type==='notes') return preset.name;
  if (type==='rhythm') return 'Rhythm Counting — '+rhythmSummary(generation).split(' · ')[0];
  return 'Staff Paper';
}
function updateTitle() {
  input('heading').value=headings[type] ?? suggestion();
  element('suggestion').hidden=headings[type]===undefined;
}
element('suggestion').onclick=()=>{
  delete headings[type];
  updateTitle();
  render();
};
const configure=element('configure');
configure.onclick=()=>{
  const expanded = configure.getAttribute('aria-expanded')!=='true';
  configure.setAttribute('aria-expanded',String(expanded));
  configure.textContent=expanded?'Show preview':'Worksheet settings';
};
let pitches: SpelledPitch[] = [], scores: RhythmScore[] = [];
const page = element('page');
const print = element('print') as HTMLButtonElement;
const pdf = element('pdf') as HTMLButtonElement;
const both = element('both') as HTMLButtonElement;
const chooseParts = partPicker(render);
let parts: Part[] = [];
function makePages(answers:boolean) {
  const pages = [makePage(answers)];
  if (type==='notes') for (const part of parts) pages.push(makePage(answers,part));
  return pages;
}
function makePage(answers:boolean,part?:Part) {
  let heading = value('heading');
  let music='', instructions='';
  if (type==='notes') {
    const format = value('format') as NoteOptions['format'];
    const continuous = value('presentation')==='continuous';
    const key = part?.key ?? preset.key;
    const tonic = format==='fixed' ? 'C' : spelling(key.tonic);
    instructions = format==='letters' ? 'Write the letter name of each note.' :
      'Write the solfège syllable for each note. '+(format==='fixed'?'Fixed':'Movable')+' Do = '+tonic+'.';
    const range = part ? {clef:part.instrument.clef,key,keyless:preset.keyless,pool:part.pitches} : preset;
    if (parts.length) {
      const name = part?.instrument.name ?? preset.name.split(' — ')[0]!;
      if (headings.notes!==undefined) heading = heading ? name+' · '+heading : name;
      else if (part) heading = name;
      if (part?.octaveNote) heading+=' · '+part.octaveNote;
    }
    music = notes(range,part?.pitches ?? pitches.slice(0,+value('questions')),{answers,signature,format,continuous});
  } else if (type==='rhythm') {
    if (!scores.length) {
      scores = Array.from({length:generation.measures>2 ? 3 : 6},()=>generateExercise(generation));
    }
    music = rhythms(scores,counting,answers);
    const rest = !counting.includeRests ? 'Skip rests.' : counting.restAppearance==='slashes' ? 'Slash rest counts.' : 'Put rests in parentheses.';
    instructions = 'Write the counts below each rhythm. '+rest;
    if (scores.some(score=>score.measures[0]!.meter[1]===4)) {
      instructions += ' Use '+(counting.vocabulary==='syllables'?'1 ti te ta':'1 e '+counting.offbeat+' a')+'.';
    }
  } else {
    for (const id of ['systems','size','spacing']) if (!input(id).validity.valid || !value(id)) throw Error('Check the number, size and spacing of the systems.');
    music = manuscript({clef:value('clef') as Paper['clef'],systems:+value('systems'),size:+value('size'),
      spacing:+value('spacing'),measures:+value('bars'),key:value('key'),meter:value('time')});
  }
  const container = document.createElement('div');
  container.innerHTML = sheet({type,heading,name:checked('name'),date:checked('date'),
    design:select('design').selectedIndex,answers,instructions},music);
  const svg=container.querySelector('svg')!;
  if (type==='notes' && parts.length) svg.setAttribute('aria-label',heading+(answers?' · Answer key':''));
  if (part) {
    svg.querySelector('#exercises')!.id+='-'+part.instrument.id;
    svg.querySelector('#sheet-title')!.id+='-'+part.instrument.id;
  }
  return svg;
}
function render() {
  element('notes-detail').textContent = preset.name;
  element('rhythm-detail').textContent = rhythmSummary(generation);
  element('keyLabel').hidden = ['none','percussion'].includes(value('clef'));
  const movable = movableReady(preset);
  select('format').options[2]!.disabled=!movable;
  if (!movable && value('format')==='movable') select('format').value='letters';
  element('movable-hint').hidden=movable;
  try {
    if (type==='notes') {
      if (!pitches.length) {
        const bag = new ShuffledBag(preset.pool);
        pitches = Array.from({length:30},()=>bag.next());
      }
      parts=chooseParts(preset,pitches.slice(0,+value('questions')));
    }
    page.replaceChildren(...makePages(type!=='paper' && checked('answer')));
    element('error').textContent='';
    print.disabled=both.disabled=pdf.disabled=false;
  } catch (error) {
    element('error').textContent=String(error instanceof Error ? error.message : error);
    page.replaceChildren();
    print.disabled=both.disabled=pdf.disabled=true;
  }
}
function activate(next:Layout['type']) {
  type=next;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-page]')) {
    const active=button.dataset.page===type;
    button.setAttribute('aria-pressed',String(active));
    element(button.dataset.page!).hidden=!active;
  }
  element('shuffle').hidden=both.hidden=element('answerLabel').hidden=type==='paper';
  input('answer').checked=false;
  updateTitle();
  render();
}
// The public staff URL is independent of the manuscript renderer’s internal ID.
const routeTypes = { notes: 'notes', rhythm: 'rhythm', paper: 'staff' } as const;
function readRoute(): Layout['type'] {
  const requested = new URLSearchParams(location.search).get('type');
  if (requested === routeTypes.paper) return 'paper';
  if (requested === routeTypes.rhythm) return 'rhythm';
  return 'notes';
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-page]')) {
  button.onclick=()=>{
    const next = button.dataset.page as Layout['type'];
    if (next === type) return;
    // Standalone file previews cannot change their query in every browser.
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.set('type',routeTypes[next]);
      history.pushState(null,'',url);
    }
    activate(next);
  };
}
window.addEventListener('popstate',()=>{
  const next = readRoute();
  if (next !== type) activate(next);
});
const options = document.querySelector<HTMLFormElement>('#options')!;
options.onsubmit=e=>e.preventDefault();
options.oninput=e=>{
  const target=e.target as HTMLElement;
  if (target.closest('#parts')) return;
  if (target.id==='heading') {
    headings[type]=value('heading');
    element('suggestion').hidden=false;
  }
  if (target.id==='paperPreset') applyPaper(select('paperPreset').selectedIndex);
  if (target.id==='clef' && value('clef')==='grand') {
    const height = 14 * +value('size'), gap = +value('spacing');
    const maximum = Math.floor((566 + gap) / (height + gap));
    if (+value('systems') > maximum) input('systems').value=String(maximum);
  }
  render();
};
input('answer').onchange=render;
element('shuffle').onclick=()=>{
  if (type==='notes') pitches=[]; else scores=[];
  render();
};
print.onclick=()=>window.print();
pdf.onclick=async()=>{
  try { await download([...page.querySelectorAll<SVGSVGElement>(':scope > svg')],type+(type!=='paper'&&checked('answer')?'-key':'')); }
  catch { element('error').textContent='PDF download failed. Choose Print and save as PDF.'; }
};
both.onclick=async()=>{
  try {
    await download([...makePages(false),...makePages(true)],type+'-worksheet-and-key');
  } catch (error) {
    element('error').textContent=error instanceof Error ? error.message : 'Could not download both pages.';
  }
};
void document.fonts.ready.then(render);
activate(readRoute());

void noteChooser((next,show) => {
  if (JSON.stringify(next.pool) !== JSON.stringify(preset.pool)) pitches=[];
  preset=next;
  signature=show;
  updateTitle();
  render();
});
rhythmChooser(generation,(next,prefs) => {
  if (JSON.stringify(next) !== JSON.stringify(generation)) scores=[];
  generation=next;
  counting=prefs;
  updateTitle();
  render();
});
