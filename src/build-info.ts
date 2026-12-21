// Stała wstawiana podczas budowy. Brak ścieżek dysku, konfiguracji hosta i danych sesji.
export const buildInfo = typeof __BUILD_INFO__ === 'undefined'
  ? { revision: 'unknown', branch: '', dirty: true, source: '', builtAt: '' }
  : __BUILD_INFO__;
export const buildLabel = `Wersja ${buildInfo.revision.slice(0, 7)}${buildInfo.dirty ? ' · robocza' : ''}`;
