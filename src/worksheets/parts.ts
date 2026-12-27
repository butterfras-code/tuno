import { stringInstruments, type Preset } from '../apps/tunotes/domain/presets.ts';
import type { SpelledPitch } from '../apps/tunotes/domain/notation.ts';
import { concertPart, octaveLabel, registers, shiftOctaves, worksheetBand, worksheetInstruments, type Instrument, type PartKey } from './ensemble.ts';

export interface Part {
  instrument: Instrument;
  pitches: SpelledPitch[];
  key: PartKey;
  octaveNote?: string;
}

export function partPicker(render: ()=>void) {
  const dialog = document.querySelector<HTMLDialogElement>('#add-parts')!;
  const choices = document.getElementById('part-choices')!;
  const list = document.getElementById('parts')!;
  const open = document.getElementById('add-pages')!;
  const written = dialog.querySelector<HTMLInputElement>('[value=written]')!;
  const concert = dialog.querySelector<HTMLInputElement>('[value=concert]')!;
  const help = document.getElementById('concert-help')!;
  // Remember manual registers separately. A written octave is never consent
  // to move a concert part away from unison.
  const selected = new Map<Instrument,{written?:number;concert?:number}>();
  let source: Instrument | undefined;
  let mode: 'written' | 'concert' = 'written';

  open.onclick=()=>{
    written.checked=mode==='written';
    concert.checked=mode==='concert';
    concert.disabled=!source;
    help.hidden=!!source;
    if (source) concert.removeAttribute('aria-describedby');
    else concert.setAttribute('aria-describedby',help.id);
    choices.replaceChildren();
    const groups = [['Strings',stringInstruments],['Band',worksheetBand]] as const;
    const stringsFirst = stringInstruments.some(i=>i.id===source?.id);
    for (const [name,group] of stringsFirst ? groups : [...groups].reverse()) {
      const section = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = name;
      section.append(legend);
      for (const instrument of group) {
        if (instrument===source) continue;
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type='checkbox';
        input.value=instrument.id;
        input.checked=selected.has(instrument);
        label.append(input,instrument.name);
        section.append(label);
      }
      choices.append(section);
    }
    dialog.showModal();
    (concert.checked && source ? concert : written).focus();
  };
  dialog.querySelector('form')!.onsubmit=e=>{
    e.preventDefault();
    mode=concert.checked ? 'concert' : 'written';
    const ids = new Set([...choices.querySelectorAll<HTMLInputElement>('input:checked')].map(input=>input.value));
    for (const instrument of worksheetInstruments) {
      if (!ids.has(instrument.id)) selected.delete(instrument);
      else if (!selected.has(instrument)) selected.set(instrument,{});
    }
    dialog.close();
    render();
  };
  dialog.querySelector<HTMLButtonElement>('button[type=button]')!.onclick=()=>dialog.close();

  return (preset:Preset,pitches:SpelledPitch[])=>{
    const next=worksheetInstruments.find(i=>i.id===preset.instrument);
    if (next!==source) for (const settings of selected.values()) delete settings.concert;
    source=next;
    if (source) selected.delete(source);
    const matching=mode==='concert';
    open.textContent=selected.size ? 'Add pages · '+(matching?'Same concert pitches':'Same written notes') : 'Add pages';
    const parts:Part[] = [];
    const errors:string[] = [];
    const focused = document.activeElement?.id;
    list.replaceChildren();
    for (const [instrument,settings] of selected) {
      const manual=settings[mode];
      const row=document.createElement('div');
      const label=document.createElement('label');
      label.textContent=instrument.name;
      const remove=document.createElement('button');
      remove.type='button';
      remove.textContent='Remove';
      remove.setAttribute('aria-label','Remove '+instrument.name);
      remove.onclick=()=>{
        selected.delete(instrument);
        render();
        open.focus();
      };
      row.append(label,remove);
      list.append(row);
      if (matching && !source) {
        errors.push(help.textContent!);
        continue;
      }
      const music=matching && source ? concertPart(pitches,preset.key,source,instrument) : {pitches,key:preset.key};
      const options=registers(music.pitches,instrument);
      const preferred=manual ?? (matching ? 0 : options[0]?.shift);
      const current=options.find(o=>o.shift===preferred);
      const select=document.createElement('select');
      select.id='register-'+instrument.id;
      select.setAttribute('aria-label',instrument.name+' written range');
      if (matching) {
        row.className='concert-register';
        label.htmlFor=select.id;
        row.append(select);
        const exact=options.find(o=>o.shift===0);
        select.add(new Option(exact ? 'Unison · '+exact.label : options.length ? 'Choose an octave' : 'No octave fits',''));
        select.options[0]!.disabled=!exact;
        for (const option of options) if (option.shift) {
          select.add(new Option(octaveLabel(option.shift)+' · '+option.label,String(option.shift)));
        }
      } else {
        label.append(select);
        select.add(new Option(options.length ? 'Auto · '+options[0]!.label : 'No octave fits',''));
        for (const option of options) select.add(new Option(option.label,String(option.shift)));
      }
      if (!current && options.length && manual!==undefined) select.add(new Option('Outside range',String(manual)));
      select.value=manual===undefined || !options.length ? '' : String(manual);
      select.disabled=!options.length;
      select.onchange=()=>{
        settings[mode]=select.value==='' ? undefined : Number(select.value);
        render();
      };
      const hint=document.createElement('small');
      if (!current) {
        const limits=instrument.ranges.full.join('–');
        if (!options.length) {
          hint.textContent='No single octave shift fits '+limits+'. Choose a narrower source range or remove this part.';
        } else if (matching) {
          hint.textContent=(manual===undefined ? 'Unison' : 'This octave')+' falls outside '+limits+'. Choose another octave or remove this part.';
        } else {
          hint.textContent='Choose Auto or another octave within '+limits+'.';
        }
        errors.push(instrument.name+' — '+hint.textContent);
      } else {
        const octaveNote=matching && current.shift ? octaveLabel(current.shift) : undefined;
        parts.push({instrument,key:music.key,pitches:shiftOctaves(music.pitches,current.shift),octaveNote});
        if (current.warning) hint.textContent=current.warning+(matching && options.length>1 ?
          ' Check this register or choose another octave.' : ' Check this register with your players or choose a narrower range.');
      }
      if (hint.textContent) {
        hint.id=select.id+'-hint';
        select.setAttribute('aria-describedby',hint.id);
        row.append(hint);
      }
    }
    if (focused?.startsWith('register-')) document.getElementById(focused)?.focus({preventScroll:true});
    if (errors.length) throw Error([...new Set(errors)].join(' '));
    return parts;
  };
}
