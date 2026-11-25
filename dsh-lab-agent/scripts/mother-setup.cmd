@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul

set "SCRIPT=%~dp0mother-setup.mjs"
if not exist "%SCRIPT%" set "SCRIPT=%~dp0mother-setup.src.mjs"
if not exist "%SCRIPT%" (
  echo [ERROR] 缺少 mother-setup.mjs。请从发布包中完整解压后运行。
  exit /b 1
)

set "NODE=node"
where node.exe >nul 2>nul
if errorlevel 1 (
  if defined DSH_HOME (
    for /d %%D in ("%DSH_HOME%\dsh-runtimes\*") do (
      if exist "%%D\dependencies\node\bin\node.exe" set "NODE=%%D\dependencies\node\bin\node.exe"
    )
  )
  for /d %%D in ("%USERPROFILE%\.dsh\dsh-runtimes\*") do (
    if exist "%%D\dependencies\node\bin\node.exe" set "NODE=%%D\dependencies\node\bin\node.exe"
  )
  if exist "%ProgramFiles%\iBM Lab Agent\node\node.exe" set "NODE=%ProgramFiles%\iBM Lab Agent\node\node.exe"
)
if "%NODE%"=="node" (
  where node.exe >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] 未找到 Node.js。请安装 Node.js 20+，或从 DSH 运行时目录运行本脚本。
    exit /b 1
  )
)

"%NODE%" "%SCRIPT%" %*
set "EXIT_CODE=%ERRORLEVEL%"
if "%EXIT_CODE%"=="0" (
  echo.
  echo 完成。
) else (
  echo.
  echo 失败，退出码 %EXIT_CODE%。
)
if not "%NO_PAUSE%"=="1" pause
exit /b %EXIT_CODE%