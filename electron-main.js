import { app, BrowserWindow, shell, Menu, dialog, ipcMain, safeStorage } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createEncryptedFileStore } = require('./electron-storage.cjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Identificação nativa no sistema operacional
app.setName('Bibicar OS');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.bibicar.os');
}

// Previne múltiplas instâncias concorrentes acessando o mesmo banco local em disco
const gotTheLock = app.requestSingleInstanceLock();

let mainWindow = null;

const VALID_KEY_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
const isValidKey = (key) => typeof key === 'string' && VALID_KEY_PATTERN.test(key);

function getStorageDir() {
  const dir = path.join(app.getPath('userData'), 'bibicar-data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

let store = null;

function getStore() {
  if (!store) {
    store = createEncryptedFileStore({
      dir: getStorageDir(),
      safeStorage,
      isValidKey,
    });
    const { migrated, errors } = store.migrateLegacyFiles();
    if (migrated > 0) {
      console.info(`[Bibicar Disk] ${migrated} arquivo(s) migrado(s) para formato cifrado.`);
    }
    for (const e of errors) {
      console.error(`[Bibicar Disk] Falha ao cifrar '${e.key}' (mantido em texto puro):`, e.error);
    }
  }
  return store;
}

function errorResult(err) {
  const code = err && typeof err === 'object' ? err.code : undefined;
  return {
    success: false,
    isDiskFull: code === 'ENOSPC',
    error: err instanceof Error ? err.message : String(err),
  };
}

function registerDiskStorageIpc() {
  ipcMain.handle('bibicar-storage:get-all', () => {
    const s = getStore();
    const result = {};
    for (const key of s.listKeys()) {
      try {
        const value = s.readKey(key);
        if (value !== null) result[key] = value;
      } catch (readErr) {
        console.warn(`[Bibicar Disk] Erro ao ler a chave '${key}':`, readErr);
      }
    }
    return result;
  });

  ipcMain.handle('bibicar-storage:set-item', (_event, key, value) => {
    try {
      getStore().writeKey(key, typeof value === 'string' ? value : JSON.stringify(value));
      return { success: true };
    } catch (err) {
      console.error(`[Bibicar Disk] Falha ao gravar '${key}' no HD/SSD:`, err);
      return errorResult(err);
    }
  });

  ipcMain.handle('bibicar-storage:remove-item', (_event, key) => {
    try {
      getStore().removeKey(key);
      return true;
    } catch (err) {
      console.warn(`[Bibicar Disk] Erro ao remover '${key}':`, err);
      return false;
    }
  });

  ipcMain.handle('bibicar-storage:sync-all', (_event, entries) => {
    if (!entries || typeof entries !== 'object') {
      return { success: false, error: 'Mapa de entradas inválido.' };
    }
    try {
      const s = getStore();
      // Valida todas as chaves antes de gravar qualquer uma
      for (const key of Object.keys(entries)) {
        if (!isValidKey(key)) throw new Error(`Chave de armazenamento inválida: ${String(key)}`);
      }
      for (const [key, value] of Object.entries(entries)) {
        if (value === null || value === undefined) {
          s.removeKey(key);
        } else {
          s.writeKey(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
      }
      return { success: true };
    } catch (err) {
      return errorResult(err);
    }
  });

  ipcMain.handle('bibicar-storage:get-disk-info', () => {
    const dir = getStorageDir();
    const s = getStore();
    const items = s.measureKeys();

    let usedBytes = 0;
    for (const item of items) usedBytes += item.bytes;

    const keyBreakdown = items
      .map((item) => ({
        key: item.key,
        bytes: item.bytes,
        kb: Math.round((item.bytes / 1024) * 10) / 10,
        percent: usedBytes > 0 ? Math.round((item.bytes / usedBytes) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.bytes - a.bytes);

    let freeBytes = null;
    let totalBytes = null;
    try {
      if (typeof fs.statfsSync === 'function') {
        const statfs = fs.statfsSync(dir);
        freeBytes = Number(statfs.bavail) * Number(statfs.bsize);
        totalBytes = Number(statfs.blocks) * Number(statfs.bsize);
      }
    } catch (err) {
      console.warn('[Bibicar Disk] statfsSync indisponível:', err);
    }

    return {
      usedBytes,
      freeBytes,
      totalBytes,
      dataPath: dir,
      keyBreakdown,
      encryption: s.status, // 'ok' | 'weak' | 'unavailable'
    };
  });
}

function resolveAppIcon() {
  const candidates = [
    path.join(__dirname, 'dist', 'pwa-512x512.png'),
    path.join(__dirname, 'public', 'pwa-512x512.png'),
    path.join(__dirname, 'dist', 'icon.png'),
    path.join(__dirname, 'public', 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow() {
  const iconPath = resolveAppIcon();

  mainWindow = new BrowserWindow({
    title: 'Bibicar OS - Gestão de Oficina Mecânica',
    width: 1280,
    height: 850,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0f172a',
    autoHideMenuBar: false,
    icon: iconPath,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Trava o título padrão do aplicativo
  mainWindow.on('page-title-updated', (e) => {
    e.preventDefault();
  });

  // Redireciona links externos (WhatsApp, etc.) para o navegador padrão do sistema operacional
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:') || url.startsWith('mailto:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const isAppFile = url.startsWith('file://') && url.includes('dist');
    if (!isAppFile && (url.startsWith('http:') || url.startsWith('https:'))) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Menu nativo profissional para desktop
  const menuTemplate = [
    {
      label: 'Arquivo',
      submenu: [
        {
          label: 'Imprimir Documento / OS',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow?.webContents.print(),
        },
        { type: 'separator' },
        {
          label: 'Recarregar',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.reload(),
        },
        {
          label: 'Sair do Sistema',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Visualizar',
      submenu: [
        { role: 'resetZoom', label: 'Tamanho Padrão (100%)' },
        { role: 'zoomIn', label: 'Aumentar Zoom' },
        { role: 'zoomOut', label: 'Diminuir Zoom' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Alternar Tela Cheia (F11)' },
      ],
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Sobre o Bibicar OS',
          click: () => {
            if (mainWindow) {
              const s = getStore();
              const encryptionText =
                s.status === 'ok'
                  ? 'Dados cifrados em disco.'
                  : s.status === 'weak'
                  ? 'Atenção: o cofre do sistema não está ativo; dados gravados sem cifragem.'
                  : 'Atenção: cifragem indisponível neste sistema; dados gravados sem cifragem.';
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Bibicar OS',
                message: 'Bibicar OS - Gestão de Oficina Mecânica',
                detail: `Versão 2.0 Desktop Offline-First\nArmazenamento nativo em disco (HD/SSD):\n${getStorageDir()}\n\n${encryptionText}`,
              });
            }
          },
        },
      ],
    },
  ];

  if (process.env.NODE_ENV === 'development') {
    menuTemplate.push({
      label: 'Desenvolvedor',
      submenu: [{ role: 'toggleDevTools', label: 'Ferramentas do Desenvolvedor' }],
    });
  }

  const menu = Menu.buildFromTemplate(menuTemplate);
  Menu.setApplicationMenu(menu);

  // Carrega os arquivos estáticos de produção gerados pelo Vite
  const indexPath = path.join(__dirname, 'dist', 'index.html');
  mainWindow.loadFile(indexPath).catch((err) => {
    console.error('[Bibicar Electron] Falha ao carregar dist/index.html:', err);
  });
}

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerDiskStorageIpc();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
