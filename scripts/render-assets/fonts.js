// Loads the brand fonts (Fontsource woff2 files, inlined by esbuild as data URLs)
// into the headless browser so Canvas textures can use the real OPay Wrapped type.

import bricolageWght from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2';
import instrumentWght from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2';
import dmMono400 from '@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2';
import dmMono500 from '@fontsource/dm-mono/files/dm-mono-latin-500-normal.woff2';

const FACES = [
  ['Bricolage Grotesque Variable', { weight: '200 800' }, bricolageWght],
  ['Instrument Sans Variable', { weight: '400 700' }, instrumentWght],
  ['DM Mono', { weight: '400' }, dmMono400],
  ['DM Mono', { weight: '500' }, dmMono500],
];

let loaded = false;

export async function loadFonts() {
  if (loaded) return;
  const jobs = FACES.map(async ([family, descriptors, url]) => {
    const face = new FontFace(family, `url(${url})`, descriptors);
    await face.load();
    document.fonts.add(face);
  });
  await Promise.all(jobs);
  // Make sure the browser has laid out every family at least once.
  const probe = document.createElement('canvas').getContext('2d');
  for (const [family] of FACES) probe.font = `600 48px "${family}"`;
  await document.fonts.ready;
  loaded = true;
}
