"""Custom exceptions for the Personal Brain subsystem."""


class BrainError(Exception):
    """Base class for all Brain errors."""


class MemoryNotFoundError(BrainError):
    """Raised when a memory cannot be found by its ID."""


class DocumentNotFoundError(BrainError):
    """Raised when a document cannot be found."""


class ConversationNotFoundError(BrainError):
    """Raised when a conversation cannot be found."""


class ProjectNotFoundError(BrainError):
    """Raised when a project cannot be found."""


class BrainDatabaseError(BrainError):
    """Raised on database-level errors."""


class EmbeddingError(BrainError):
    """Raised when embedding generation fails."""


class DocumentParseError(BrainError):
    """Raised when a document cannot be parsed."""
