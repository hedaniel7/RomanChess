/** Dateien liegen neben der Seite; die Einzelseite für das iPad legt sie stattdessen eingebettet in window.ASSETS ab. */
export const asset = (name: string) => (window as unknown as { ASSETS?: Record<string, string> }).ASSETS?.[name] ?? `./battle/${name}`;
