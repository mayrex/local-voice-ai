import os, sys
os.environ['JARVIS_COMPUTER_USE_ENABLED'] = 'true'
sys.stdout.reconfigure(encoding='utf-8')

print('=== TEST 20: run_command vari comandi ===')
from local_voice_ai.computer_use.commands import run_command

tests = [
    ('dir C:\\Users\\Negrero\\Desktop', 'cmd', 'List Desktop'),
    ('git --version', 'powershell', 'Git version'),
    ('python --version', 'powershell', 'Python version'),
    ('Get-Process | Select-Object -First 3 Name,Id | Format-Table', 'powershell', 'Process list PS'),
    ('$env:USERNAME', 'powershell', 'Username env'),
]

for cmd, shell, desc in tests:
    r = run_command(cmd, shell=shell, timeout=10)
    out = r.stdout.strip()[:100] if r.stdout else ''
    err = r.stderr.strip()[:60] if r.stderr else ''
    status = 'PASS' if r.exit_code == 0 else f'FAIL (exit={r.exit_code})'
    print(f'  [{status}] {desc}')
    if out: print(f'    -> {repr(out[:80])}')
    if err and r.exit_code != 0: print(f'    stderr: {repr(err[:60])}')
