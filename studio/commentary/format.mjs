/** One turn to a line, so a changed joke is one changed line for whoever reviews it. */
export function format(all) {
  const value = item => Array.isArray(item) ? `[${item.map(value).join(', ')}]` : JSON.stringify(item);
  const turn = ({ who, says, steph, carl, when, extra }) => `{ ${Object.entries({ who, says, steph, carl, when, extra: extra || undefined })
    .flatMap(([name, item]) => item === undefined ? [] : `"${name}": ${value(item)}`).join(', ')} }`;
  const talk = ({ turns, pace }, pad) => `{${pace && pace !== 1 ? ` "pace": ${pace},` : ''} "turns": [${turns.length ? `\n${turns.map(item => pad + '  ' + turn(item)).join(',\n')}\n${pad}` : ''}] }`;
  const take = ({ before, after }) => `      {\n        "before": ${talk(before, '        ')}${after?.turns.length ? `,\n        "after": ${talk(after, '        ')}` : ''}\n      }`;
  const greeting = ({ title, about, locked, turns, pace }) => `{\n${Object.entries({ title, about, locked }).map(([name, words]) => `    "${name}": ${JSON.stringify(words)},\n`).join('')}    ${talk({ turns, pace }, '    ').slice(1, -1).trim().replace(' "turns"', '\n    "turns"')}\n  }`;
  return `{\n${Object.entries(all).map(([id, { about, label, takes, ...rest }]) => id === 'welcome' ? `  "welcome": ${greeting({ about, ...rest })}` :
    `  ${JSON.stringify(id)}: {\n${label === undefined ? '' : `    "label": ${JSON.stringify(label)},\n`}    "about": ${JSON.stringify(about)},\n    "takes": [\n${takes.map(take).join(',\n')}\n    ]\n  }`).join(',\n')}\n}\n`;
}
