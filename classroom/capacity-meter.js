// Local entry point for capacity-test.mjs only. No payloads or credentials.
// Instance counters restart on eviction. Use for short, continuous runs only.
export { default } from './worker.js';
import { Room as BaseRoom } from './worker.js';

export class Room extends BaseRoom {
  reads = 0;
  writes = 0;
  query(sql, ...params) {
    const cursor = this.sql.exec(sql, ...params);
    const rows = cursor.toArray();
    this.reads += cursor.rowsRead;
    this.writes += cursor.rowsWritten;
    return rows;
  }
  async erase() {
    console.log('Pre-cleanup SQL rows', { reads: this.reads, writes: this.writes });
    await super.erase();
  }
}
