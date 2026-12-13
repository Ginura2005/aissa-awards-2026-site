@echo off
REM AISSA Score Updater — Task Scheduler Entry Point
REM This runs in --auto mode (no prompts, uses saved WhatsApp counts)
cd /d "%~dp0"
python main.py --auto
