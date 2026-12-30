/** One turn to a line, so a changed joke is one changed line for whoever reviews it. */
export function format(all) {
  const turn = ({ who, says, mood, then, extra }) => JSON.stringify({ who, says, mood, then, extra: extra || undefined })
    .replace(/","/g, '", "').replace(/":/g, '": ').replace(/([}\d]|"),"/g, '$1, "').replace(/^{/, '{ ').replace(/}$/, ' }');
  const talk = ({ turns, pace }, pad) => `{${pace && pace !== 1 ? ` "pace": ${pace},` : ''} "turns": [${turns.length ? `\n${turns.map(item => pad + '  ' + turn(item)).join(',\n')}\n${pad}` : ''}] }`;
  const take = ({ before, after }) => `      {\n        "before": ${talk(before, '        ')}${after?.turns.length ? `,\n        "after": ${talk(after, '        ')}` : ''}\n      }`;
  const greeting = ({ title, about, locked, turns, pace }) => `{\n${Object.entries({ title, about, locked }).map(([name, words]) => `    "${name}": ${JSON.stringify(words)},\n`).join('')}    ${talk({ turns, pace }, '    ').slice(1, -1).trim().replace(' "turns"', '\n    "turns"')}\n  }`;
  return `{\n${Object.entries(all).map(([id, { about, takes, ...rest }]) => id === 'welcome' ? `  "welcome": ${greeting({ about, ...rest })}` :
    `  ${JSON.stringify(id)}: {\n    "about": ${JSON.stringify(about)},\n    "takes": [\n${takes.map(take).join(',\n')}\n    ]\n  }`).join(',\n')}\n}\n`;
}
