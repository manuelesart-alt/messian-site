import { defineConfig } from 'astro/config';
import { mkdir, writeFile } from 'node:fs/promises';

// Кадры из видео (src/lib/media.js) кладём рядом с готовыми страницами
const thumbs = {
  name: 'thumbs',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const files = globalThis.messianThumbs;
      if (!files?.size) return;
      await mkdir(new URL('thumbs/', dir), { recursive: true });
      await Promise.all([...files].map(async ([name, data]) => writeFile(new URL(`thumbs/${name}`, dir), await data)));
    },
  },
};

// Адрес приходит от GitHub Pages при сборке, поэтому свой домен подключится без правок кода.
export default defineConfig({
  site: process.env.SITE_ORIGIN || 'https://manuelesart-alt.github.io',
  base: process.env.SITE_BASE ?? '/messian-site',
  trailingSlash: 'always',
  compressHTML: true,
  build: { assets: 'a', inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
  integrations: [thumbs],
  vite: { build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'] } },
});
