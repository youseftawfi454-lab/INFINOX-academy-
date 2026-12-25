import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webNodeModules = path.join(__dirname, 'node_modules');

/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    [require.resolve('tailwindcss', { paths: [webNodeModules] })]: {
      config: path.join(__dirname, 'tailwind.config.ts'),
    },
    [require.resolve('autoprefixer', { paths: [webNodeModules] })]: {},
  },
};

export default config;

