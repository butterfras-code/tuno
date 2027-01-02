declare const COMMUNITY_BUILD: boolean;
export const community = typeof COMMUNITY_BUILD !== 'undefined' && COMMUNITY_BUILD;

export const officialNames = {
  board: 'Show & Tail', tuno: 'tUno', tunotes: 'tuNotes', rhythm: 'Uno234', metronome: 'UnoMet',
  arcade: 'Play Time', character: 'Uno', suite: "Uno's Practice Tools",
  memory: 'Uno Says', relay: 'Hot Dog', merge: 'Mutt Merge', sweeper: 'Yard Sweeper',
  zoomies: 'Zoomies', guard: 'Yard Guard', craft: 'Rhythm Craft', explorer: 'Paw-sition Practice',
  timeStarter: 'Time with the Buddies', yardView: 'Yard view', yardCast: 'Who’s in the yard',
  classic: 'tUno Classic', sunny: 'Sunny Yard', under: 'Under the Shed', wonderland: 'Uno’s Christmas Blanket',
  tutorials: 'Down With Dogs', tutorialsLine: 'Let the squirrels teach you how to tUno',
};
export const communityNames: typeof officialNames = {
  board: 'Studio Board', tuno: 'Studio', tunotes: 'Notes', rhythm: 'Rhythm', metronome: 'Tempo',
  arcade: 'Games', character: 'Pip', suite: 'Music Practice',
  memory: 'Echo', relay: 'Pass the Beat', merge: 'Note Merge', sweeper: 'Rhythm Hunt',
  zoomies: 'Note Race', guard: 'Note Defense', craft: 'Beat Builder', explorer: 'Position Practice',
  timeStarter: 'Time with Pip', yardView: 'Clock view', yardCast: 'Characters',
  classic: 'Classic', sunny: 'Light', under: 'Dark', wonderland: 'Winter',
  tutorials: 'Lessons', tutorialsLine: 'Learn by watching and by doing',
};
export const names = community ? communityNames : officialNames;

/** Page titles. The build writes them into the pages, because a link preview reads a page without running it. */
export const toolTitles = ({ tuno, metronome }: typeof officialNames) =>
  ({ tuner: `Tune — ${tuno}`, tone: `Tone — ${tuno}`, metronome: `${metronome} — ${tuno}` });

// Simulation keys and saved state keep the original member IDs.
export const companionNames = community
  ? { Uno: names.character, Daisy: 'Dot', Trooper: 'Dash', Percy: 'Pulse', Ollie: 'Echo' }
  : { Uno: names.character, Daisy: 'Daisy', Trooper: 'Trooper', Percy: 'Percy', Ollie: 'Ollie', Squirrels: 'Squirrels' };
