import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installResources } from '../scripts/install-resources.ts';
import { officialInstall, type InstallBrand } from '../src/shared/brand/install.ts';

const community: InstallBrand = {
  apps: {
    tuno: { name: 'Practice', title: 'Music Practice' },
    tunotes: { name: 'Notes', title: 'Note Reading' },
    rhythm: { name: 'Rhythm', title: 'Rhythm Practice' },
  },
  icons: {
    192: new URL('./fixtures/community/icon-192.png', import.meta.url),
    512: new URL('./fixtures/community/icon-512.png', import.meta.url),
  },
};

for (const [id, label] of [['tuno', 'tUno'], ['tunotes', 'tuNotes'], ['rhythm', 'Uno234']] as const) {
  test(`${id} install identity can change without moving the installed app`, async () => {
    const official = await installResources(id, 'Practice', officialInstall);
    const neutral = await installResources(id, 'Practice', community);
    const manifest = JSON.parse(official.manifest);
    assert.equal(manifest.short_name, label);
    assert.equal(manifest.scope, id === 'tuno' ? '/' : './');
    assert.equal(manifest.start_url, id === 'tuno' ? '/tune/' : './');
    assert.deepEqual(JSON.parse(neutral.manifest), {
      ...manifest, name: community.apps[id].title, short_name: community.apps[id].name,
    });
    for (const size of [192, 512]) {
      const filename = `icon-${size}.png`;
      assert.ok(manifest.icons.some((icon: { src: string }) =>
        icon.src === (id === 'tuno' ? '/tune/' : './') + filename));
      assert.notDeepEqual(official.icons[filename], neutral.icons[filename]);
      for (const pack of [official, neutral]) {
        const png = pack.icons[filename];
        assert.ok(png);
        assert.equal(png.readUInt32BE(0), 0x89504e47);
        assert.equal(png.readUInt32BE(16), size);
        assert.equal(png.readUInt32BE(20), size);
      }
    }
  });
}
