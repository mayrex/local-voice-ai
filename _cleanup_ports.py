"""Kill any process listening on Jarvis ports before startup."""
import subprocess

for port in [8080, 7880, 8081]:
    r = subprocess.run(["netstat", "-ano"], capture_output=True, text=True)
    for line in r.stdout.splitlines():
        if f":{port} " in line and "LISTENING" in line:
            pid = line.split()[-1]
            subprocess.run(["taskkill", "/PID", pid, "/F", "/T"], capture_output=True)
            print(f"  Porta {port}: terminato PID {pid}")
