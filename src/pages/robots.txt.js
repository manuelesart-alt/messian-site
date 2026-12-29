import { asset } from '../lib/i18n.js';
export const GET = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(asset('sitemap.xml'), site).href}\n`);
