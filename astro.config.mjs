// Astro ayarları: sitenin adresi, alt klasörü ve kullanılan eklentiler.
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://celilozyurt.github.io',
  base: '/cellist',
  vite: { plugins: [tailwindcss()] },
});
