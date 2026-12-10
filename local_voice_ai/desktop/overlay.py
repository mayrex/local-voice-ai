"""Floating overlay widget for Teach Mode.

Runs in a dedicated daemon thread (tkinter requires its own thread when the
main thread is owned by the asyncio event loop). Thread-safe communication
happens via a queue polled by tkinter's after() scheduler.

On Windows the window is made click-through (WS_EX_TRANSPARENT) so it
never steals focus or intercepts mouse events from the applications below.
"""
from __future__ import annotations

import logging
import queue as _queue_module
import sys
import threading
import tkinter as tk
from typing import Optional

from .models import WidgetState

logger = logging.getLogger("desktop.overlay")

_IS_WINDOWS = sys.platform == "win32"

# Widget geometry
_IDLE_SIZE = 28          # diameter of the idle dot (px)
_CARD_WIDTH = 280        # width of the explanation card (px)
_CARD_MAX_HEIGHT = 180   # max height of the explanation card (px)
_OFFSET_X = 20           # offset from cursor
_OFFSET_Y = 20

# Colors
_BG_IDLE = "#1a1a2e"
_BG_CARD = "#16213e"
_BG_HEADER = "#0f3460"
_FG_TEXT = "#e0e0e0"
_FG_ACCENT = "#4a9eff"
_FG_ERROR = "#ff6b6b"
_BORDER = "#4a9eff"


class OverlayWindow(threading.Thread):
    """Floating overlay widget running in its own daemon thread.

    Usage (from any thread):
        overlay = OverlayWindow()
        overlay.start()
        overlay.wait_until_ready()

        overlay.show()
        overlay.move_to(x, y)
        overlay.set_state(WidgetState.ANALYZING)
        overlay.set_explanation("Title", "Long explanation text here...")
        overlay.hide()
        overlay.destroy()
    """

    def __init__(self) -> None:
        super().__init__(daemon=True, name="jarvis-overlay")
        self._cmd_queue: _queue_module.Queue = _queue_module.Queue()
        self._ready = threading.Event()
        self._root: Optional[tk.Tk] = None
        self._canvas: Optional[tk.Canvas] = None
        self._frame: Optional[tk.Frame] = None
        self._title_label: Optional[tk.Label] = None
        self._text_label: Optional[tk.Label] = None
        self._state = WidgetState.IDLE
        self._visible = False
        self._anim_step = 0

    # ------------------------------------------------------------------
    # Public API (called from other threads)
    # ------------------------------------------------------------------

    def wait_until_ready(self, timeout: float = 5.0) -> bool:
        return self._ready.wait(timeout)

    def show(self) -> None:
        self._enqueue("show")

    def hide(self) -> None:
        self._enqueue("hide")

    def destroy(self) -> None:
        self._enqueue("destroy")

    def move_to(self, x: int, y: int) -> None:
        self._enqueue("move", x=x, y=y)

    def set_state(self, state: WidgetState) -> None:
        self._enqueue("set_state", state=state)

    def set_explanation(self, title: str, text: str) -> None:
        self._enqueue("set_explanation", title=title, text=text)

    def set_error(self, text: str) -> None:
        self._enqueue("set_error", text=text)

    # ------------------------------------------------------------------
    # Thread entry point
    # ------------------------------------------------------------------

    def run(self) -> None:
        try:
            self._root = tk.Tk()
            self._setup_window()
            self._ready.set()
            self._root.after(50, self._process_queue)
            self._root.after(500, self._animate)
            self._root.mainloop()
        except Exception as exc:
            logger.error("Overlay thread error: %s", exc)
            self._ready.set()

    # ------------------------------------------------------------------
    # Window setup (called in tkinter thread)
    # ------------------------------------------------------------------

    def _setup_window(self) -> None:
        root = self._root
        root.overrideredirect(True)       # no title bar / borders
        root.attributes("-topmost", True)  # always on top
        root.attributes("-alpha", 0.93)
        root.config(bg=_BG_IDLE)

        # Canvas for IDLE dot / spinner
        self._canvas = tk.Canvas(
            root, width=_IDLE_SIZE, height=_IDLE_SIZE,
            bg=_BG_IDLE, highlightthickness=0
        )
        self._canvas.pack()

        # Card frame (hidden by default)
        self._frame = tk.Frame(root, bg=_BG_CARD, bd=0)

        header = tk.Frame(self._frame, bg=_BG_HEADER, padx=8, pady=4)
        header.pack(fill="x")

        self._title_label = tk.Label(
            header, text="Jarvis",
            font=("Segoe UI", 9, "bold"),
            fg=_FG_ACCENT, bg=_BG_HEADER, anchor="w"
        )
        self._title_label.pack(fill="x")

        self._text_label = tk.Label(
            self._frame, text="",
            font=("Segoe UI", 9),
            fg=_FG_TEXT, bg=_BG_CARD,
            wraplength=_CARD_WIDTH - 20,
            justify="left",
            padx=10, pady=8,
        )
        self._text_label.pack(fill="both")

        # Place off-screen initially
        root.geometry(f"+{-200}+{-200}")

        # Windows click-through
        if _IS_WINDOWS:
            self._apply_click_through()

    def _apply_click_through(self) -> None:
        try:
            import ctypes
            GWL_EXSTYLE = -20
            WS_EX_LAYERED = 0x00080000
            WS_EX_TRANSPARENT = 0x00000020
            WS_EX_NOACTIVATE = 0x08000000

            self._root.update()  # ensure window is created
            hwnd = self._root.winfo_id()
            style = ctypes.windll.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
            ctypes.windll.user32.SetWindowLongW(
                hwnd, GWL_EXSTYLE,
                style | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE
            )
        except Exception as exc:
            logger.debug("Could not apply click-through: %s", exc)

    # ------------------------------------------------------------------
    # Queue processing (runs in tkinter thread)
    # ------------------------------------------------------------------

    def _enqueue(self, cmd: str, **kwargs) -> None:
        self._cmd_queue.put((cmd, kwargs))

    def _process_queue(self) -> None:
        try:
            while True:
                cmd, kwargs = self._cmd_queue.get_nowait()
                self._handle_command(cmd, **kwargs)
        except _queue_module.Empty:
            pass
        if self._root:
            self._root.after(50, self._process_queue)

    def _handle_command(self, cmd: str, **kwargs) -> None:
        if cmd == "show":
            self._do_show()
        elif cmd == "hide":
            self._do_hide()
        elif cmd == "destroy":
            self._do_destroy()
        elif cmd == "move":
            self._do_move(kwargs["x"], kwargs["y"])
        elif cmd == "set_state":
            self._do_set_state(kwargs["state"])
        elif cmd == "set_explanation":
            self._do_set_explanation(kwargs["title"], kwargs["text"])
        elif cmd == "set_error":
            self._do_set_error(kwargs["text"])

    # ------------------------------------------------------------------
    # Actual UI operations (must run in tkinter thread)
    # ------------------------------------------------------------------

    def _do_show(self) -> None:
        self._visible = True
        self._root.deiconify()

    def _do_hide(self) -> None:
        self._visible = False
        self._root.geometry(f"+{-500}+{-500}")

    def _do_destroy(self) -> None:
        self._visible = False
        try:
            self._root.destroy()
            self._root = None
        except Exception:
            pass

    def _do_move(self, x: int, y: int) -> None:
        if not self._visible:
            return
        # Clamp to screen bounds
        try:
            sw = self._root.winfo_screenwidth()
            sh = self._root.winfo_screenheight()
        except Exception:
            sw, sh = 1920, 1080

        if self._state in (WidgetState.EXPLAINING, WidgetState.ANALYZING, WidgetState.ERROR):
            w, h = _CARD_WIDTH, _CARD_MAX_HEIGHT
        else:
            w, h = _IDLE_SIZE, _IDLE_SIZE

        px = min(x + _OFFSET_X, sw - w - 5)
        py = min(y + _OFFSET_Y, sh - h - 5)
        px = max(px, 5)
        py = max(py, 5)
        self._root.geometry(f"+{px}+{py}")

    def _do_set_state(self, state: WidgetState) -> None:
        self._state = state
        if state == WidgetState.IDLE:
            self._show_idle_view()
        elif state in (WidgetState.DETECTING, WidgetState.ANALYZING):
            self._show_analyzing_view()
        elif state == WidgetState.EXPLAINING:
            self._show_card_view()
        elif state == WidgetState.ERROR:
            self._show_error_view()

    def _do_set_explanation(self, title: str, text: str) -> None:
        if self._title_label:
            self._title_label.config(text=title or "Jarvis")
        if self._text_label:
            self._text_label.config(text=text, fg=_FG_TEXT)
        self._do_set_state(WidgetState.EXPLAINING)

    def _do_set_error(self, text: str) -> None:
        if self._title_label:
            self._title_label.config(text="Errore")
        if self._text_label:
            self._text_label.config(text=text, fg=_FG_ERROR)
        self._do_set_state(WidgetState.ERROR)

    def _show_idle_view(self) -> None:
        self._frame.pack_forget()
        self._canvas.config(width=_IDLE_SIZE, height=_IDLE_SIZE)
        self._canvas.pack()
        self._draw_idle_dot()
        self._root.config(bg=_BG_IDLE)
        self._resize_to(_IDLE_SIZE, _IDLE_SIZE)

    def _show_analyzing_view(self) -> None:
        self._frame.pack_forget()
        self._canvas.config(width=_IDLE_SIZE * 2, height=_IDLE_SIZE)
        self._canvas.pack()
        self._draw_spinner()
        self._root.config(bg=_BG_IDLE)
        self._resize_to(_IDLE_SIZE * 2, _IDLE_SIZE)

    def _show_card_view(self) -> None:
        self._canvas.pack_forget()
        self._frame.pack(fill="both", expand=True)
        self._root.config(bg=_BG_CARD)
        self._root.update_idletasks()
        h = min(self._frame.winfo_reqheight(), _CARD_MAX_HEIGHT)
        self._resize_to(_CARD_WIDTH, h)

    def _show_error_view(self) -> None:
        self._canvas.pack_forget()
        self._frame.pack(fill="both", expand=True)
        self._root.config(bg=_BG_CARD)
        self._root.update_idletasks()
        h = min(self._frame.winfo_reqheight(), _CARD_MAX_HEIGHT)
        self._resize_to(_CARD_WIDTH, h)

    def _resize_to(self, w: int, h: int) -> None:
        try:
            x = self._root.winfo_x()
            y = self._root.winfo_y()
            self._root.geometry(f"{w}x{h}+{x}+{y}")
        except Exception:
            pass

    def _draw_idle_dot(self) -> None:
        c = self._canvas
        c.delete("all")
        c.create_oval(4, 4, _IDLE_SIZE - 4, _IDLE_SIZE - 4,
                      fill=_FG_ACCENT, outline="#ffffff", width=1)
        c.create_text(_IDLE_SIZE // 2, _IDLE_SIZE // 2,
                      text="J", fill="white", font=("Segoe UI", 8, "bold"))

    def _draw_spinner(self) -> None:
        c = self._canvas
        c.delete("all")
        dots = ["●", "○", "○"]
        step = self._anim_step % 3
        dots[step] = "●"
        for i in range(3):
            x = 10 + i * 18
            dots_char = "●" if i == step else "○"
            c.create_text(x, _IDLE_SIZE // 2, text=dots_char,
                          fill=_FG_ACCENT, font=("Segoe UI", 10))

    def _animate(self) -> None:
        if self._state in (WidgetState.DETECTING, WidgetState.ANALYZING):
            self._anim_step += 1
            self._draw_spinner()
        if self._root:
            self._root.after(400, self._animate)
