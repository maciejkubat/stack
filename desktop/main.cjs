// Electron desktop shell for Stack. Loads the built web app from dist/ in a
// single window. Packaged by scripts/build-desktop.js with @electron/packager.

const { app, BrowserWindow, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.setName('Stack');

function findDistIndex() {
  const local = path.join(__dirname, 'dist', 'index.html'); // packaged app / staged root
  if (fs.existsSync(local)) return local;
  const sibling = path.join(__dirname, '..', 'dist', 'index.html'); // running from repo root
  return sibling;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 960,
    height: 540,
    useContentSize: true,
    minWidth: 640,
    minHeight: 360,
    backgroundColor: '#0b0c0f',
    title: 'Stack',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadFile(findDistIndex());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
