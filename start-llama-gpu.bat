@echo off
setlocal
cd /d "%~dp0"
echo Starting llama-server with Vulkan GPU offload (AMD RX 5700 XT)...
".local-voice-ai\llama-vulkan\llama-server.exe" ^
  --host 0.0.0.0 ^
  --port 11434 ^
  -m ".local-voice-ai\models\gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf" ^
  --alias gemma-4-e2b ^
  --ctx-size 4096 ^
  --parallel 4 ^
  --n-gpu-layers 999 ^
  --no-mmproj ^
  --reasoning off
