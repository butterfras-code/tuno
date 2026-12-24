// Local entry point for capacity-test.mjs and scale-check.mjs only. No payloads or credentials.
// Instance counters restart on eviction. Use for short, continuous runs only.
export { default } from './worker.js';
import { Room as BaseRoom } from './worker.js';

export class Room extends BaseRoom {
  rowsRead = 0;
  rowsWritten = 0;
  alarms = 0;
  query(sql, ...params) {
    const cursor = this.sql.exec(sql, ...params);
    const rows = cursor.toArray();
    this.rowsRead += cursor.rowsRead;
    this.rowsWritten += cursor.rowsWritten;
    return rows;
  }
  // Each new alarm time is billed as one written row.
  schedule(state) {
    this.alarms++;
    return super.schedule(state);
  }
  webSocketMessage(ws, message) {
    if (message !== 'meter') return super.webSocketMessage(ws, message);
    ws.send(JSON.stringify({ meter: { rowsRead: this.rowsRead, rowsWritten: this.rowsWritten, alarms: this.alarms } }));
  }
  async erase() {
    console.log('Pre-cleanup SQL rows', { reads: this.rowsRead, writes: this.rowsWritten });
    await super.erase();
  }
}
