const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    win.loadFile('src/ui/index.html');
    // win.webContents.openDevTools(); // Optional: for debugging
}

app.whenReady().then(() => {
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

// --- IPC Handlers (Replicating server.py logic) ---

ipcMain.handle('solve', async (event, data) => {
    const tempFilename = path.join(app.getPath('userData'), 'temp_problem.txt');

    try {
        // Write data to temp file
        fs.writeFileSync(tempFilename, data);

        // Run C++ Solver
        return new Promise((resolve, reject) => {
            const solverPath = path.join(__dirname, 'src', 'backend', 'jssp-solver.exe');
            const solver = spawn(solverPath, [tempFilename, '--json'], {
                cwd: path.dirname(solverPath) // Run in backend dir
            });

            let stdout = '';
            let stderr = '';

            solver.stdout.on('data', (chunk) => {
                stdout += chunk;
            });

            solver.stderr.on('data', (chunk) => {
                stderr += chunk;
            });

            solver.on('close', (code) => {
                // Clean up temp file
                try {
                    if (fs.existsSync(tempFilename)) {
                        fs.unlinkSync(tempFilename);
                    }
                } catch (e) {
                    console.error("Failed to delete temp file:", e);
                }

                if (code !== 0) {
                    reject({ error: 'Solver failed', details: stderr });
                } else {
                    resolve(stdout);
                }
            });

            solver.on('error', (err) => {
                reject({ error: 'Failed to spawn solver', details: err.message });
            });
        });
    } catch (error) {
        return { error: error.message };
    }
});

ipcMain.handle('get-uml', async () => {
    return new Promise((resolve, reject) => {
        const solverPath = path.join(__dirname, 'src', 'backend', 'jssp-solver.exe');
        const solver = spawn(solverPath, ['--uml'], {
            cwd: path.dirname(solverPath)
        });

        let stdout = '';
        let stderr = '';

        solver.stdout.on('data', (chunk) => {
            stdout += chunk;
        });

        solver.stderr.on('data', (chunk) => {
            stderr += chunk;
        });

        solver.on('close', (code) => {
            if (code !== 0) {
                // Return error diagram
                resolve(`classDiagram\n note "Server Error: ${stderr}"`);
            } else {
                let umlContent = stdout;

                // --- DATA SANITIZATION FOR MERMAID (Ported from server.py) ---
                if (!umlContent.includes("classDiagram")) {
                    umlContent = "classDiagram\n" + umlContent;
                }

                // 1. Protect Arrows
                umlContent = umlContent.replace(/--\|>/g, '___INHERIT___');
                umlContent = umlContent.replace(/<\|--/g, '___INHERIT_REV___');
                umlContent = umlContent.replace(/\.\.\|>/g, '___REALIZ___');
                umlContent = umlContent.replace(/<\|\.\./g, '___REALIZ_REV___');
                umlContent = umlContent.replace(/-->/g, '___ASSOC___');
                umlContent = umlContent.replace(/\.\.>/g, '___DEPEND___');
                umlContent = umlContent.replace(/\*--/g, '___COMP___');
                umlContent = umlContent.replace(/o--/g, '___AGGR___');

                // 2. Fix C++ Templates
                umlContent = umlContent.replace(/</g, '~').replace(/>/g, '~');

                // 3. Restore Arrows
                umlContent = umlContent.replace(/___INHERIT___/g, ' --|> ');
                umlContent = umlContent.replace(/___INHERIT_REV___/g, ' <|-- ');
                umlContent = umlContent.replace(/___REALIZ___/g, ' ..|> ');
                umlContent = umlContent.replace(/___REALIZ_REV___/g, ' <|.. ');
                umlContent = umlContent.replace(/___ASSOC___/g, ' --> ');
                umlContent = umlContent.replace(/___DEPEND___/g, ' ..> ');
                umlContent = umlContent.replace(/___COMP___/g, ' *-- ');
                umlContent = umlContent.replace(/___AGGR___/g, ' o-- ');

                resolve(umlContent);
            }
        });

        solver.on('error', (err) => {
            resolve(`classDiagram\n note "Spawn Error: ${err.message}"`);
        });
    });
});
