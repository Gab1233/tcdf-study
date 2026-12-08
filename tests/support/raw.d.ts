// Import de arquivo como texto (Vite/Vitest), ex.: o SQL de uma migração.
declare module '*?raw' {
  const content: string;
  export default content;
}
