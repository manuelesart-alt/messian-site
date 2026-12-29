import { defineConfig } from 'astro/config';

// Адрес приходит от GitHub Pages при сборке, поэтому свой домен подключится без правок кода.
export default defineConfig({
  site: process.env.SITE_ORIGIN || 'https://manuelesart-alt.github.io',
  base: process.env.SITE_BASE ?? '/messian-site',
  trailingSlash: 'always',
  compressHTML: true,
  build: { assets: 'a', inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
  vite: { build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'] } },
});
