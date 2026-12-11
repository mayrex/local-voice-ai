"""BrainSystem — singleton that owns the Personal Brain subsystem."""
from __future__ import annotations

import logging

from .database import get_db_path, init_database
from .embeddings import embeddings_available

logger = logging.getLogger("brain.system")

_brain_system: "BrainSystem | None" = None


class BrainSystem:
    """Singleton lifecycle manager for the Personal Brain.

    Call ``BrainSystem.instance()`` from anywhere; the first call initialises
    the SQLite database.
    """

    def __init__(self) -> None:
        self._initialized = False

    def initialize(self) -> None:
        if self._initialized:
            return
        init_database()
        self._initialized = True
        logger.info(
            "Personal Brain ready — db: %s — embeddings: %s",
            get_db_path(),
            "enabled" if embeddings_available() else "disabled (FTS only)",
        )

    @property
    def db_path(self) -> str:
        return get_db_path()

    @property
    def embeddings_enabled(self) -> bool:
        return embeddings_available()


def get_brain_system() -> BrainSystem:
    """Return (and lazily initialize) the global BrainSystem singleton."""
    global _brain_system
    if _brain_system is None:
        _brain_system = BrainSystem()
        _brain_system.initialize()
    return _brain_system
