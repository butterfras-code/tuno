import { bandInstruments, instruments, stringInstruments, type Preset } from '../apps/tunotes/domain/presets.ts';
import type { SpelledPitch } from '../apps/tunotes/domain/notation.ts';
import { registers, shiftOctaves, type Instrument } from './ensemble.ts';

export interface Part {
  instrument: Instrument;
  pitches: SpelledPitch[];
}

export function partPicker(render: ()=>void) {
  const dialog = document.querySelector<HTMLDialogElement>('#add-parts')!;
  const choices = document.getElementById('part-choices')!;
  const list = document.getElementById('parts')!;
  const open = document.getElementById('add-pages')!;
  const selected = new Map<Instrument,number | undefined>();
  let source: string | undefined;

  open.onclick=()=>{
    choices.replaceChildren();
    const groups = [['Strings',stringInstruments],['Band',bandInstruments]] as const;
    const stringsFirst = stringInstruments.some(i=>i.id===source);
    for (const [name,group] of stringsFirst ? groups : [...groups].reverse()) {
      const section = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = name;
      section.append(legend);
      for (const instrument of group) {
        if (instrument.id===source) continue;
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
  };
  dialog.querySelector('form')!.onsubmit=e=>{
    e.preventDefault();
    const ids = new Set([...choices.querySelectorAll<HTMLInputElement>('input:checked')].map(input=>input.value));
    for (const instrument of instruments) {
      if (!ids.has(instrument.id)) selected.delete(instrument);
      else if (!selected.has(instrument)) selected.set(instrument,undefined);
    }
    dialog.close();
    render();
  };
  dialog.querySelector<HTMLButtonElement>('button[type=button]')!.onclick=()=>dialog.close();

  return (preset:Preset,pitches:SpelledPitch[])=>{
    source=preset.instrument;
    const parts:Part[] = [];
    const errors:string[] = [];
    const focused = document.activeElement?.id;
    list.replaceChildren();
    for (const [instrument,manual] of selected) {
      if (instrument.id===source) {
        selected.delete(instrument);
        continue;
      }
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
      const options=registers(pitches,instrument);
      const current=manual===undefined ? options[0] : options.find(o=>o.shift===manual);
      const select=document.createElement('select');
      select.id='register-'+instrument.id;
      select.setAttribute('aria-label',instrument.name+' written range');
      select.add(new Option(options.length ? 'Auto · '+options[0]!.label : 'No octave fits',''));
      for (const option of options) select.add(new Option(option.label,String(option.shift)));
      if (!current && options.length) select.add(new Option('Outside range',String(manual)));
      select.value=manual===undefined || !options.length ? '' : String(manual);
      select.disabled=!options.length;
      select.onchange=()=>{
        selected.set(instrument,select.value==='' ? undefined : Number(select.value));
        render();
      };
      label.append(select);
      row.append(label,remove);
      const hint=document.createElement('small');
      if (!current) {
        const limits=instrument.ranges.full.join('–');
        hint.textContent=options.length ? 'Choose Auto or another octave within '+limits+'.' :
          'No single octave shift fits '+limits+'. Choose a narrower source range or remove this part.';
        errors.push(instrument.name+' — '+hint.textContent);
      } else {
        parts.push({instrument,pitches:shiftOctaves(pitches,current.shift)});
        if (current.warning) hint.textContent=current.warning+' Check this register with your players or choose a narrower range.';
      }
      if (hint.textContent) row.append(hint);
      list.append(row);
    }
    if (focused?.startsWith('register-')) document.getElementById(focused)?.focus({preventScroll:true});
    if (errors.length) throw Error(errors.join(' '));
    return parts;
  };
}
