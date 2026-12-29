from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException, status

from app.services.store import Conflict, NotAllowed, NotFound
from app.services.supabase import ServiceUnavailable


@contextmanager
def store_errors() -> Iterator[None]:
    """Translate store exceptions into clear HTTP errors."""
    try:
        yield
    except NotFound:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.") from None
    except NotAllowed:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role does not allow this action.") from None
    except Conflict as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from None
    except ServiceUnavailable:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The service is not answering. Please try again in a minute.") from None
