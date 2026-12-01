// Bandeja del sistema con la cara de Titi. Las dependencias de Electron se
// inyectan para poder probar el módulo sin Electron.
export const TRAY_TITLE = 'Phantom Workspace';

// Carga una imagen con nativeImage; si falta o está vacía devuelve null.
export function loadIcon(nativeImage, file) {
  try {
    const image = nativeImage.createFromPath(file);
    return image && !image.isEmpty() ? image : null;
  } catch { return null; }
}

export function trayTooltip(count = 0) {
  const pending = Number.isInteger(count) && count > 0 ? count : 0;
  if (!pending) return TRAY_TITLE;
  return `${TRAY_TITLE} · ${pending} ${pending === 1 ? 'sesión te necesita' : 'sesiones te necesitan'}`;
}

export function traySize(platform = process.platform) {
  return platform === 'win32' ? 16 : 22;
}

// Devuelve { setPending, destroy } o null si no hay icono o el sistema no
// admite bandeja: la app arranca igual.
export function createTray({ Tray, Menu, nativeImage, iconPath, onOpen, onQuit, platform = process.platform }) {
  try {
    const image = loadIcon(nativeImage, iconPath);
    if (!image) return null;
    const size = traySize(platform);
    const tray = new Tray(image.resize({ width: size, height: size }));
    tray.setToolTip(trayTooltip(0));
    tray.on('click', () => onOpen());
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir Phantom Workspace', click: () => onOpen() },
      { type: 'separator' },
      { label: 'Salir', click: () => onQuit() },
    ]));
    let destroyed = false;
    return {
      setPending(count) { if (!destroyed) tray.setToolTip(trayTooltip(count)); },
      destroy() { if (!destroyed) { destroyed = true; tray.destroy(); } },
    };
  } catch { return null; }
}
