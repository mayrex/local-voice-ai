"""Screen recording via mss + ffmpeg subprocess.

The recorder captures frames from mss in a background thread and pipes them
to ffmpeg (if available) for MP4 encoding. If ffmpeg is missing, frames are
saved as JPEG files in a fallback folder.
"""
from __future__ import annotations

import logging
import os
import queue
import shutil
import subprocess
import threading
import time
from pathlib import Path

from .exceptions import RecordingError
from .models import RecordingStatus

logger = logging.getLogger(__name__)

_DEFAULT_OUTPUT_DIR = str(Path.home() / "Videos" / "Jarvis")


class ScreenRecorder:
    """Singleton screen recorder. Use get_recorder() to obtain the instance."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._pause_event = threading.Event()
        self._pause_event.set()  # not paused by default
        self._frame_queue: queue.Queue = queue.Queue(maxsize=60)
        self._ffmpeg_proc: subprocess.Popen | None = None
        self._start_time: float = 0.0
        self._pause_start: float = 0.0
        self._paused_duration: float = 0.0
        self._is_recording = False
        self._is_paused = False
        self._output_path = ""
        self._fps = 30
        self._frame_count = 0
        self._fallback_dir: str | None = None

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def start(
        self,
        monitor: int = 1,
        fps: int = 30,
        output_dir: str | None = None,
    ) -> dict:
        """Start screen recording.

        Args:
            monitor: Monitor index (1 = primary).
            fps: Frames per second.
            output_dir: Directory for the output file. Defaults to ~/Videos/Jarvis.

        Returns:
            dict with 'status' and 'output_path'.
        """
        with self._lock:
            if self._is_recording:
                return {"status": "already_recording", "output_path": self._output_path}

            out_dir = Path(output_dir or _DEFAULT_OUTPUT_DIR)
            try:
                out_dir.mkdir(parents=True, exist_ok=True)
            except OSError as e:
                raise RecordingError(f"Cannot create output directory: {e}") from e

            timestamp = time.strftime("%Y%m%d_%H%M%S")
            ffmpeg = shutil.which("ffmpeg")

            if ffmpeg:
                output_path = str(out_dir / f"jarvis_{timestamp}.mp4")
                self._output_path = output_path
                self._start_ffmpeg(ffmpeg, output_path, fps, monitor)
            else:
                # Fallback: save JPEG frames
                fallback_dir = str(out_dir / f"jarvis_{timestamp}_frames")
                os.makedirs(fallback_dir, exist_ok=True)
                self._fallback_dir = fallback_dir
                self._output_path = fallback_dir
                logger.warning(
                    "ffmpeg not found — saving JPEG frames to %s", fallback_dir
                )

            self._fps = fps
            self._frame_count = 0
            self._is_recording = True
            self._is_paused = False
            self._paused_duration = 0.0
            self._start_time = time.monotonic()
            self._stop_event.clear()
            self._pause_event.set()

            self._thread = threading.Thread(
                target=self._capture_loop,
                args=(monitor, fps),
                daemon=True,
                name="screen_recorder",
            )
            self._thread.start()

            logger.info("screen recording started: %s", self._output_path)
            return {
                "status": "recording_started",
                "output_path": self._output_path,
                "fps": fps,
                "has_ffmpeg": ffmpeg is not None,
            }

    def pause(self) -> dict:
        """Pause recording."""
        with self._lock:
            if not self._is_recording:
                return {"status": "not_recording"}
            if self._is_paused:
                return {"status": "already_paused"}
            self._is_paused = True
            self._pause_event.clear()
            self._pause_start = time.monotonic()
            return {"status": "paused"}

    def resume(self) -> dict:
        """Resume a paused recording."""
        with self._lock:
            if not self._is_recording:
                return {"status": "not_recording"}
            if not self._is_paused:
                return {"status": "not_paused"}
            self._is_paused = False
            self._paused_duration += time.monotonic() - self._pause_start
            self._pause_event.set()
            return {"status": "resumed"}

    def stop(self) -> dict:
        """Stop recording and finalize the output file.

        Returns:
            dict with 'status' and 'output_path'.
        """
        with self._lock:
            if not self._is_recording:
                return {"status": "not_recording"}

            self._stop_event.set()
            self._pause_event.set()  # unblock if paused

        if self._thread:
            self._thread.join(timeout=15)

        # Close ffmpeg
        if self._ffmpeg_proc:
            try:
                self._ffmpeg_proc.stdin.close()
                self._ffmpeg_proc.wait(timeout=30)
            except Exception:
                self._ffmpeg_proc.kill()
            self._ffmpeg_proc = None

        output = self._output_path
        with self._lock:
            self._is_recording = False
            self._is_paused = False
            self._output_path = ""

        logger.info("screen recording stopped: %s (%d frames)", output, self._frame_count)
        return {
            "status": "recording_stopped",
            "output_path": output,
            "frame_count": self._frame_count,
        }

    def get_status(self) -> RecordingStatus:
        """Return current recording status."""
        with self._lock:
            duration = 0.0
            if self._is_recording:
                elapsed = time.monotonic() - self._start_time - self._paused_duration
                if self._is_paused:
                    elapsed -= time.monotonic() - self._pause_start
                duration = max(0.0, elapsed)
            return RecordingStatus(
                is_recording=self._is_recording,
                is_paused=self._is_paused,
                duration_seconds=round(duration, 1),
                output_path=self._output_path,
                fps=self._fps,
                frame_count=self._frame_count,
            )

    # ------------------------------------------------------------------
    # Private implementation
    # ------------------------------------------------------------------

    def _start_ffmpeg(self, ffmpeg: str, output_path: str, fps: int, monitor: int) -> None:
        """Launch ffmpeg subprocess that reads raw BGRA from stdin."""
        try:
            import mss

            with mss.MSS() as sct:
                mon = sct.monitors[monitor]
                width, height = mon["width"], mon["height"]
        except Exception as e:
            raise RecordingError(f"Cannot determine monitor size: {e}") from e

        cmd = [
            ffmpeg,
            "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-pix_fmt", "bgra",
            "-s", f"{width}x{height}",
            "-r", str(fps),
            "-i", "pipe:0",
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-crf", "23",
            "-pix_fmt", "yuv420p",
            output_path,
        ]
        self._ffmpeg_proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    def _capture_loop(self, monitor: int, fps: int) -> None:
        """Background thread: grab frames and write to ffmpeg or fallback."""
        try:
            import mss
        except ImportError:
            logger.error("mss not installed — cannot record screen")
            return

        interval = 1.0 / fps
        fallback_dir = self._fallback_dir

        with mss.MSS() as sct:
            while not self._stop_event.is_set():
                self._pause_event.wait()
                if self._stop_event.is_set():
                    break

                t0 = time.monotonic()
                try:
                    mon = sct.monitors[monitor]
                    shot = sct.grab(mon)
                    raw = bytes(shot.bgra)

                    if self._ffmpeg_proc and self._ffmpeg_proc.stdin:
                        try:
                            self._ffmpeg_proc.stdin.write(raw)
                        except (BrokenPipeError, OSError):
                            break
                    elif fallback_dir:
                        from PIL import Image

                        frame_path = os.path.join(
                            fallback_dir, f"frame_{self._frame_count:06d}.jpg"
                        )
                        img = Image.frombytes("RGBA", (shot.width, shot.height), raw)
                        img.save(frame_path, "JPEG", quality=85)

                    self._frame_count += 1
                except Exception:
                    logger.debug("frame capture error", exc_info=True)

                elapsed = time.monotonic() - t0
                sleep_time = interval - elapsed
                if sleep_time > 0:
                    self._stop_event.wait(sleep_time)


# Module-level singleton
_recorder: ScreenRecorder | None = None


def get_recorder() -> ScreenRecorder:
    """Return the module-level ScreenRecorder singleton."""
    global _recorder
    if _recorder is None:
        _recorder = ScreenRecorder()
    return _recorder
