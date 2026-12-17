const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bibicarDesktop', {
  isDesktop: true,
  getAll: () => ipcRenderer.invoke('bibicar-storage:get-all'),
  setItem: (key, value) => ipcRenderer.invoke('bibicar-storage:set-item', key, value),
  removeItem: (key) => ipcRenderer.invoke('bibicar-storage:remove-item', key),
  syncAll: (entries) => ipcRenderer.invoke('bibicar-storage:sync-all', entries),
  getDiskInfo: () => ipcRenderer.invoke('bibicar-storage:get-disk-info'),
});
