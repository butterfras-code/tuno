/** Classroom tempo designations. Each lower bound is inclusive. */
export const tempoDogs = [
  { min: 0, name: 'Largo Labrador', breed: 'labrador' },
  { min: 48, name: 'Lento Leonberger', breed: 'leonberger' },
  { min: 60, name: 'Adagio Akita', breed: 'akita' },
  { min: 76, name: 'Andante Airedale', breed: 'airedale' },
  { min: 96, name: 'Moderato Mutt', breed: 'mutt' },
  { min: 120, name: 'Allegro Aussie', breed: 'aussie' },
  { min: 148, name: 'Vivace Vizsla', breed: 'vizsla' },
  { min: 180, name: 'Presto Poodle', breed: 'poodle' },
  { min: 216, name: 'Prestissimo Pug', breed: 'pug' },
] as const;
export function tempoDog(bpm: number) {
  const next = tempoDogs.findIndex(dog => bpm < dog.min);
  return tempoDogs[next < 0 ? tempoDogs.length - 1 : Math.max(0,next - 1)]!;
}
