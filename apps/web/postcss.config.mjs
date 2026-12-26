import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const webDir = dirname(fileURLToPath(import.meta.url));
const tailwindcss = require.resolve('tailwindcss');
const autoprefixer = require.resolve('autoprefixer');

/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    [tailwindcss]: {
      config: join(webDir, 'tailwind.config.ts'),
    },
    [autoprefixer]: {},
  },
};

export default config;
