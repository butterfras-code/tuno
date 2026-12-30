import type { Exchange } from './cues.ts';

/** What Steph and Carl say before each demonstration in Watch. Steph calls the play. Carl is against the dogs until he
 * forgets. The joke is on the two of them, and never on someone who is learning. Each round of the Tour takes the next
 * exchange, so give those at least two. Keep a line under 42 characters: it has two seconds. */
export const calls: Readonly<Record<string, readonly Exchange[]>> = {
  'yard-guard': [
    { steph: 'Yard Guard! It’s dogs versus squirrels!', carl: 'Go, family! …Nice reading, though.', mood: ['cheer', 'dry'] },
    { steph: 'One dog, one tree, a lot of squirrels.', carl: 'Nobody tell that dog about teamwork.', mood: 'dry' },
  ],
  'chromatic-tug': [
    { steph: 'Chromatic Tug! Somebody grab the rope!', carl: 'That dog hasn’t let go since Tuesday.', mood: 'dry' },
    { steph: 'Here comes a note from outside the key!', carl: 'Bold. I like bold.', mood: 'cheer' },
  ],
  'bugle-call': [
    { steph: 'A whole bugle call, and zero valves!', carl: 'Finally, my kind of workload.', mood: 'dry' },
    { steph: 'One slide, seven positions. Go!', carl: 'I pulled something just watching.', mood: 'dry' },
  ],
  'rehearsal-board': [
    { steph: 'Teachers, two minutes on the clock!', carl: 'Easy. Just don’t look at the dog.', mood: 'dry' },
    { steph: 'Can this class get ready in time?', carl: 'With that dog watching? Good luck.', mood: 'dry' },
  ],
  'mutt-merge': [
    { steph: 'Mutt Merge! Little notes, big finish!', carl: 'Same way I stack acorns.', mood: 'dry' },
    { steph: 'They’re going for the double whole!', carl: 'That’s eight beats. I’ve napped less.', mood: 'dry' },
  ],
  'tuner-trail': [
    { steph: 'Quiet, please. They’re lining up a note.', carl: 'Little sharp. …I’m not helping.', mood: 'dry' },
    { steph: 'Straight down the middle wins a treat!', carl: 'The DOG gets the treat? Objection.', mood: 'protest' },
  ],
  'rhythm-craft': [
    { steph: 'Hard hats on! It’s Rhythm Craft!', carl: 'Do they build trees? Asking for me.', mood: 'dry' },
    { steph: 'Solve the rhythm and the crew builds!', carl: 'I’ll supervise. From up here.', mood: 'dry' },
  ],
  'big-dream': [
    { steph: 'Shh! Ollie’s having that dream again.', carl: 'Which dream? …Steph? Which dream?' },
    { steph: 'And now, a quiet little celebration.', carl: 'Good. I could use some quiet.', mood: 'dry' },
  ],
  'count-then-play': [
    { steph: 'Count it first. Then play it!', carl: 'One, two… okay, I’m with them.', mood: ['cheer', 'dry'] },
    { steph: 'Same rhythm, now with a steady beat!', carl: 'My foot’s tapping. Strike that.', mood: ['cheer', 'dry'] },
  ],
  // These wait in Explore.
  'note-names': [{ steph: 'Note names! Eyes on the staff!', carl: 'I love this part. I’m taking notes.', mood: ['cheer', 'dry'] }],
  'trumpet-warm-up': [{ steph: 'Trumpet warm-up! Just four notes.', carl: 'Four good ones. I can’t wait.', mood: 'cheer' }],
  'bass-fixed-do': [{ steph: 'Bass clef, with syllables this time!', carl: 'Fa, so good.', mood: 'dry' }],
  'piano-challenge': [{ steph: 'Ten right notes, and the clock’s running!', carl: 'Miss one? Shake it off. I always do.', mood: 'dry' }],
};
