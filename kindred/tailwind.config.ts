import type { Config } from 'tailwindcss';
const config: Config = { content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'], theme: { extend: { colors: { kindred: { coral: '#FF6674', blush: '#F7A6B5', lilac: '#A995E9', peach: '#FFAD70', cream: '#FFF0ED', plum: '#48283F' } }, fontFamily: { sans: ['Arial', 'Helvetica', 'sans-serif'] } } }, plugins: [] };
export default config;
