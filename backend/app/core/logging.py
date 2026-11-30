"""Structured logging setup with PII & credential redaction for Mosaic SmartCare backend."""

import logging
import re
import sys


_SENSITIVE_PATTERNS = [
    (re.compile(r"(Bearer\s+)[A-Za-z0-9\-_\.]+", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"(gsk_[A-Za-z0-9]+)"), "[REDACTED_GROQ_KEY]"),
    (re.compile(r"(sb_secret_[A-Za-z0-9\-_]+)"), "[REDACTED_SUPABASE_SECRET]"),
    (re.compile(r"(eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)"), "[REDACTED_JWT]"),
]


class SensitiveDataRedactingFilter(logging.Filter):
    """Ensure credentials, bearer tokens, and raw JWTs are never written to logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            msg = record.msg
            for pattern, replacement in _SENSITIVE_PATTERNS:
                msg = pattern.sub(replacement, msg)
            record.msg = msg
        if record.args:
            sanitized_args = []
            for arg in record.args if isinstance(record.args, tuple) else (record.args,):
                if isinstance(arg, str):
                    s = arg
                    for pattern, replacement in _SENSITIVE_PATTERNS:
                        s = pattern.sub(replacement, s)
                    sanitized_args.append(s)
                else:
                    sanitized_args.append(arg)
            record.args = tuple(sanitized_args) if isinstance(record.args, tuple) else sanitized_args[0]
        return True


def configure_logging(level: str = "INFO") -> None:
    """Configure root logger format, level, and redaction filter."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(SensitiveDataRedactingFilter())
    logging.basicConfig(
        level=numeric_level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        handlers=[handler],
        force=True,
    )
