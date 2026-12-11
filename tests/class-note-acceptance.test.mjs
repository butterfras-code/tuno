import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../classroom/worker.js';

test('class note answers accept the first submission, ignore revisions and reject stale prompts', async () => {
  const state = {round:'current',expires:Date.now()+60000,collective:true,mode:'practice',prompt:{id:1},settings:{}};
  let answer = null;
  const errors = [], broadcasts = [];
  const ws = {deserializeAttachment:()=>({role:'student',name:'A'}),send:m=>errors.push(JSON.parse(m))};
  const room = Object.assign(Object.create(Room.prototype), {
    load:()=>state,
    query(sql,...values) {
      if(sql.startsWith('UPDATE') && answer === null) answer=values[0];
      return [{name:'A',answer}];
    },
    broadcast:()=>broadcasts.push(answer),
  });
  const send=(value,prompt=state.prompt.id)=>room.webSocketMessage(ws,JSON.stringify({action:'noteAnswer',round:state.round,prompt,answer:value}));
  await send('C'); assert.equal(answer,'"C"');
  await send('D'); assert.equal(answer,'"C"','Accepted answers cannot be revised');
  assert.deepEqual(broadcasts,['"C"','"C"'],'Retry acknowledges the accepted value');
  state.prompt={id:2}; answer=null;
  await send('E',1); assert.equal(answer,null); assert.equal(errors.length,1);
  await send('D'); assert.equal(answer,'"D"','The next note accepts a fresh answer');
});
