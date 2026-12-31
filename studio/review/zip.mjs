import { crc32 } from 'node:zlib';

/** A zip of files that are already compressed, so they are only stored. files: [{ name, data }] */
export function zip(files, now = new Date()) {
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = Math.max(0, now.getFullYear() - 1980) << 9 | now.getMonth() + 1 << 5 | now.getDate();
  const parts = [], index = []; let at = 0;
  for (const { name, data } of files) {
    const label = Buffer.from(name), about = Buffer.alloc(26);
    // Version, names in UTF-8, stored, time, day, checksum, both sizes, name length and no extra field.
    [20, 0x800, 0, time, day].forEach((n, i) => about.writeUInt16LE(n, i * 2));
    about.writeUInt32LE(crc32(data), 10); about.writeUInt32LE(data.length, 14); about.writeUInt32LE(data.length, 18); about.writeUInt16LE(label.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
    parts.push(Buffer.from('PK\x03\x04'), about, label, data);
    index.push(Buffer.from('PK\x01\x02\x14\x00'), about, tail, label);
    at += 30 + label.length + data.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(list.length, 8); end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, list, Buffer.from('PK\x05\x06'), end]);
}
