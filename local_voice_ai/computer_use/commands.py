"""Shell command execution.

All functions are synchronous and should be called via asyncio.to_thread().
Commands run via PowerShell or cmd without shell=True (subprocess list form).
"""
from __future__ import annotations

import logging
import subprocess

from .exceptions import CommandExecutionError
from .models import CommandResult

logger = logging.getLogger(__name__)

_MAX_OUTPUT = 8000  # characters

# Force PowerShell to emit UTF-8 so we can decode it reliably
_UTF8_PREFIX = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; "


def run_command(
    command: str,
    working_dir: str = "",
    shell: str = "powershell",
    timeout: int = 30,
) -> CommandResult:
    """Execute a shell command and return its output.

    Args:
        command: The command string to execute.
        working_dir: Working directory for the command. Defaults to user home.
        shell: 'powershell' (default) or 'cmd'.
        timeout: Maximum execution time in seconds.

    Returns:
        CommandResult with stdout, stderr, exit_code, timed_out.

    Raises:
        CommandExecutionError: If the subprocess cannot be started.
    """
    if shell == "cmd":
        args = ["cmd.exe", "/C", command]
    else:
        args = [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            _UTF8_PREFIX + command,
        ]

    cwd = working_dir if working_dir else None

    logger.info("running command (%s): %s", shell, command)

    try:
        result = subprocess.run(
            args,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            cwd=cwd,
        )
    except subprocess.TimeoutExpired:
        logger.warning("command timed out after %ds: %s", timeout, command)
        return CommandResult(
            stdout="",
            stderr=f"Command timed out after {timeout} seconds.",
            exit_code=-1,
            timed_out=True,
        )
    except FileNotFoundError as e:
        raise CommandExecutionError(f"Shell not found: {args[0]}") from e
    except OSError as e:
        raise CommandExecutionError(f"Failed to run command: {e}") from e

    stdout = result.stdout[:_MAX_OUTPUT]
    stderr = result.stderr[:_MAX_OUTPUT]

    if len(result.stdout) > _MAX_OUTPUT:
        stdout += f"\n[output truncated — {len(result.stdout)} total chars]"
    if len(result.stderr) > _MAX_OUTPUT:
        stderr += f"\n[stderr truncated — {len(result.stderr)} total chars]"

    logger.info("command exit_code=%d", result.returncode)
    return CommandResult(
        stdout=stdout,
        stderr=stderr,
        exit_code=result.returncode,
        timed_out=False,
    )
