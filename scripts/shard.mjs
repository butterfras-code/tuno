/** TUNO_SHARD=1/3 keeps every third scene, so separate processes can share a long check. Ask once for each scene, in order. */
export function shard(setting = process.env.TUNO_SHARD ?? '1/1') {
  const [part, parts] = setting.split('/').map(Number);
  if (!(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts)) throw Error(`TUNO_SHARD must look like 1/3, not ${setting}`);
  let scene = 0;
  return { parts, mine: () => scene++ % parts === part - 1 };
}
