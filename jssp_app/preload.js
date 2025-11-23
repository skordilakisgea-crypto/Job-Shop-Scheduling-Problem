const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    solve: (data) => ipcRenderer.invoke('solve', data),
    getUml: () => ipcRenderer.invoke('get-uml')
});
