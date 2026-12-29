// Sets the PIN that the dashboard's Promote to main button asks for. Only a person at a terminal can answer.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { PIN_LENGTH, pinFile, pinIsSet, savePin } from './release.mjs';

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('Run this yourself in a terminal. Agents must not set the release PIN.');
  process.exit(1);
}
const silent = new Writable({ write: (chunk, encoding, done) => done() });
const lines = createInterface({ input: process.stdin, output: silent, terminal: true });
lines.on('SIGINT', () => { console.log('\nNothing changed.'); process.exit(1); });
const ask = question => new Promise(resolve => { process.stdout.write(question); lines.question('', answer => { process.stdout.write('\n'); resolve(answer.trim()); }); });

console.log(`${pinIsSet(pinFile()) ? 'This replaces the release PIN.' : 'Choose a release PIN.'} At least ${PIN_LENGTH} characters. Nothing shows while you type.`);
const pin = await ask('New PIN: '), again = await ask('Once more: ');
lines.close();
if (pin !== again) { console.error('Those were different. Nothing changed.'); process.exit(1); }
try { savePin(pinFile(), pin); } catch (error) { console.error(`${error.message} Nothing changed.`); process.exit(1); }
console.log('Saved. The dashboard asks for it from now on; no restart is needed.');
