@echo off
echo Installing dependencies for JSSP Application...

cd jssp_app
if exist package.json (
    echo Installing Node.js dependencies...
    call npm install
) else (
    echo ERROR: package.json not found in jssp_app directory!
    pause
    exit /b 1
)

echo.
echo Setup complete! You can now run the application using start.bat
pause
