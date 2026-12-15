@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================================
echo   轻识 SnapOCR — 可选：打包脱离 Python 的独立单文件 EXE
echo   （提示：本机日常使用更推荐 01 脚本生成的 30KB 极速启动器）
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 Python，请先安装 Python 3.10+。
    pause
    exit /b 1
)

set "VENV_DIR=%~dp0.snapocr_venv"
if not exist "%VENV_DIR%\Scripts\python.exe" (
    echo [1/4] 正在创建独立打包环境...
    python -m venv "%VENV_DIR%"
)

echo [2/4] 正在安装识别依赖与 PyInstaller...
"%VENV_DIR%\Scripts\python.exe" -m pip install --upgrade pip -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\Scripts\python.exe" -m pip install --upgrade pip
"%VENV_DIR%\Scripts\pip.exe" install pillow keyboard pyperclip pystray pyinstaller rapidocr-openvino -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\Scripts\pip.exe" install pillow keyboard pyperclip pystray pyinstaller rapidocr-openvino
if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
)

echo [2.5/4] 正在切换为无界面精简版 opencv-python-headless...
"%VENV_DIR%\Scripts\pip.exe" uninstall -y opencv-python >nul 2>nul
"%VENV_DIR%\Scripts\pip.exe" install --force-reinstall --no-deps opencv-python-headless -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\Scripts\pip.exe" install --force-reinstall --no-deps opencv-python-headless
echo [3/4] 正在打包独立单文件 SnapOCR_Standalone.exe（约需 30-60 秒）...
"%VENV_DIR%\Scripts\pyinstaller.exe" --noconfirm --clean --noconsole --onefile --icon="snapocr.ico" --add-data "snapocr.ico;." --collect-all rapidocr_openvino --exclude-module unittest --exclude-module pydoc --exclude-module doctest --exclude-module test --exclude-module lib2to3 --exclude-module idlelib --exclude-module turtle --exclude-module turtledemo --exclude-module matplotlib --exclude-module scipy --exclude-module pandas --exclude-module IPython --exclude-module pytest --exclude-module xmlrpc --exclude-module ftplib --exclude-module imaplib --exclude-module poplib --exclude-module smtplib --exclude-module nntplib --exclude-module telnetlib --name "SnapOCR_Standalone" "snapocr_windows.py"
if errorlevel 1 (
    echo [错误] EXE 打包失败，请查看上方提示。
    pause
    exit /b 1
)

echo [4/4] 正在清理临时目录...
if exist "%~dp0dist\SnapOCR_Standalone.exe" (
    copy /y "%~dp0dist\SnapOCR_Standalone.exe" "%~dp0SnapOCR_Standalone.exe" >nul
)
if exist "%~dp0build" rmdir /s /q "%~dp0build"
if exist "%~dp0dist" rmdir /s /q "%~dp0dist"
if exist "%~dp0SnapOCR_Standalone.spec" del /f /q "%~dp0SnapOCR_Standalone.spec"

echo.
echo   独立单文件版打包完成：SnapOCR_Standalone.exe
echo.
explorer /select,"%~dp0SnapOCR_Standalone.exe"
pause
