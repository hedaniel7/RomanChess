// Baut nur die Kampfprobe (battle.html) nach dist-battle/. Aufruf: npm run build:battle
export default { base: './', build: { outDir: 'dist-battle', emptyOutDir: true, modulePreload: false, chunkSizeWarningLimit: 2000, rollupOptions: { input: 'battle.html' } } };
