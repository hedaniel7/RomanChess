// Baut das Schlachtfeld-Schach (schlacht.html) nach dist-battle/. Aufruf: npm run build:battle
// Die Probeseite mit einzelnen Kämpfen: PAGE=battle.html npm run build:battle
export default { base: './', build: { outDir: 'dist-battle', emptyOutDir: true, modulePreload: false, chunkSizeWarningLimit: 2000, rollupOptions: { input: process.env.PAGE ?? 'schlacht.html' } } };
