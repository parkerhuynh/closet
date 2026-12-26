const { contextBridge, ipcRenderer } = require('electron');
const names = ['load', 'save', 'savePhoto', 'deletePhoto', 'showData', 'convertPhoto', 'readText', 'findCity', 'forecast', 'calendar', 'readPage', 'fetchPhoto'];
contextBridge.exposeInMainWorld('desktop', Object.fromEntries(names.map(n => [n, (...args) => ipcRenderer.invoke(n, ...args)])));
