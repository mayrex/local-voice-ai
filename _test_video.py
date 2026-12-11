"""Test video pipeline and agent connectivity."""
import os, sys, asyncio
os.environ['JARVIS_COMPUTER_USE_ENABLED'] = 'true'
sys.stdout.reconfigure(encoding='utf-8')

print('=== TEST 21: mss - Frame capture speed ===')
import mss, time
from PIL import Image

try:
    frames = 0
    errors = 0
    t0 = time.monotonic()
    with mss.MSS() as sct:
        mon = sct.monitors[1]
        for _ in range(10):
            try:
                shot = sct.grab(mon)
                raw = bytes(shot.bgra)
                assert len(raw) == shot.width * shot.height * 4
                frames += 1
            except Exception as e:
                errors += 1
                print(f'  Frame error: {e}')
    elapsed = time.monotonic() - t0
    fps = frames / elapsed
    print(f'Captured {frames}/10 frames in {elapsed:.2f}s = {fps:.1f} fps')
    print(f'Resolution: {shot.width}x{shot.height}')
    print(f'Errors: {errors}')
    print('PASS' if errors == 0 else f'PARTIAL ({errors} errors)')
except Exception as e:
    print(f'FAIL: {e}')

print()
print('=== TEST 22: VideoInput frame production ===')
try:
    import mss
    from livekit import rtc

    def grab_frame(monitor_index):
        with mss.MSS() as sct:
            monitor = sct.monitors[monitor_index]
            shot = sct.grab(monitor)
            return rtc.VideoFrame(
                width=shot.width,
                height=shot.height,
                type=rtc.VideoBufferType.BGRA,
                data=bytes(shot.bgra),
            )

    frame = grab_frame(1)
    print(f'VideoFrame: {frame.width}x{frame.height} type={frame.type}')
    print(f'Data size: {len(frame.data)} bytes (expected {frame.width*frame.height*4})')
    assert len(frame.data) == frame.width * frame.height * 4
    print('PASS')
except Exception as e:
    print(f'FAIL: {e}')

print()
print('=== TEST 23: API /api/status ===')
import urllib.request
try:
    with urllib.request.urlopen('http://localhost:8080/api/status', timeout=5) as r:
        import json
        data = json.loads(r.read())
        print(f'ready: {data["ready"]}')
        for c in data.get("children", []):
            print(f'  child: {c["name"]} ready={c["ready"]} running={c["running"]} restarts={c["restarts"]}')
        print('PASS')
except Exception as e:
    print(f'FAIL: {e}')

print()
print('=== TEST 24: LiveKit connectivity ===')
try:
    with urllib.request.urlopen('http://localhost:7880', timeout=3) as r:
        print(f'LiveKit HTTP: {r.status}')
except Exception as e:
    # LiveKit WebRTC server usually returns 404 on HTTP but means it's up
    if '404' in str(e) or 'Remote end closed' in str(e) or 'Connection reset' in str(e):
        print(f'LiveKit reachable (HTTP 404 expected): PASS')
    else:
        print(f'LiveKit check: {e}')

print()
print('=== TEST 25: Token endpoint ===')
try:
    with urllib.request.urlopen('http://localhost:8080/api/token', timeout=5) as r:
        import json
        data = json.loads(r.read())
        has_token = 'accessToken' in data or 'token' in data or 'access_token' in data
        print(f'Token fields: {list(data.keys())}')
        print('PASS' if has_token else 'WARN: unexpected response format')
except Exception as e:
    print(f'FAIL: {e}')
