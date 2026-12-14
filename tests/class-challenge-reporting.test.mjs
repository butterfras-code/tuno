import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../classroom/worker.js';

test('challenge snapshots are cumulative, scoped to the round, and cannot replace final results', async () => {
  const state = {round:'current', expires:Date.now()+60000, collective:true, mode:'challenge'};
  let answer = null;
  const actor = {role:'student', name:'A'};
  const errors = [], broadcasts = [];
  const ws = {deserializeAttachment:()=>actor, send:m=>errors.push(JSON.parse(m))};
  const room = Object.assign(Object.create(Room.prototype), {
    load:()=>state, save() {}, ctx:{getWebSockets:()=>[]},
    query(sql, ...values) {
      if (sql.startsWith('UPDATE')) { if (answer === null) answer = values[0]; return []; }
      return [{name:'A',answer}];
    },
    broadcast:(_s, include)=>broadcasts.push(['teacher','student','projector'].filter(role=>include({role,name:'A'}))),
  });
  const result = {range:'Flute', attempts:3, correct:2, activeMs:1000, score:1, qualified:false, end:'working'};
  const send = (action, extra={}, round='current')=>room.webSocketMessage(ws, JSON.stringify({action,round,result:{...result,...extra}}));
  await send('challengeProgress');
  assert.equal(room.roster(state)[0].progress.correct,2);
  assert.equal(room.roster(state)[0].submitted,0);
  assert.deepEqual(broadcasts,[['teacher']]);
  await send('challengeProgress',{attempts:2,correct:1});
  assert.equal(state.challengeProgress.students.A.attempts,3);
  await send('challengeResult',{end:'completed',attempts:4,correct:3,activeMs:2000});
  assert.equal(JSON.parse(answer).attempts,4);
  await send('challengeProgress',{attempts:5,correct:4,activeMs:3000});
  await send('challengeResult',{end:'completed',attempts:5,correct:4,activeMs:3000});
  assert.equal(JSON.parse(answer).attempts,4);
  state.round = 'replacement'; answer = null;
  assert.equal(room.roster(state)[0].progress,undefined);
  await send('challengeProgress');
  assert.equal(errors.length,1);
  await send('challengeProgress',{activeMs:-1},'replacement');
  assert.equal(errors.length,2);
});

test('ending a challenge discards progress and resets only occupied answer slots', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE seats(answer TEXT, revision INTEGER);
      INSERT INTO seats VALUES ('{}',0), (NULL,0), ('{}',2)`);
    const state = {round:'old', expires:Date.now()+60000, collective:true, mode:'challenge',
      challengeProgress:{round:'old', students:{A:{attempts:1}}}};
    const room = Object.assign(Object.create(Room.prototype), {
      ctx:{storage:{transactionSync:fn=>fn(), setAlarm:async()=>{}}, getWebSockets:()=>[]},
      load:()=>state, save() {},
      query:sql => db.prepare(sql).run(),
    });
    const ws = {deserializeAttachment:()=>({role:'teacher'}), send:assert.fail};
    await room.webSocketMessage(ws, JSON.stringify({action:'endRound',round:'old'}));
    assert.equal(state.mode,'lobby');
    assert.equal(state.challengeProgress,null);
    assert.equal(db.prepare('SELECT changes() AS n').get().n,2);
    assert.equal(db.prepare('SELECT count(*) AS n FROM seats WHERE answer IS NULL AND revision=0').get().n,3);
  } finally { db.close(); }
});
