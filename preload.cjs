const { contextBridge, ipcRenderer } = require('electron');
const names = ['load', 'putItem', 'removeItem', 'addFeedback', 'removeFeedback', 'setFeedback', 'setCity', 'setUnits', 'setEventOccasion', 'addCalendar', 'removeCalendar', 'events',
  'savePhoto', 'showData', 'convertPhoto', 'readText', 'recognize', 'findCutOut', 'findCity', 'forecast', 'readPage', 'fetchPhoto', 'phoneInfo', 'phoneOn', 'phoneOff', 'updateInfo', 'checkUpdate', 'openDownload', 'restartToUpdate'];
contextBridge.exposeInMainWorld('desktop', { ...Object.fromEntries(names.map(n => [n, (...args) => ipcRenderer.invoke(n, ...args)])), onChange: fn => { ipcRenderer.on('changed', () => fn()); } });
