"""Who is asking? Shared by the text, image and video routes."""
from typing import Optional

from fastapi import HTTPException


def verified_user_id(authorization: Optional[str], client) -> str:
    """Checks the Supabase login token sent by the frontend and returns the user's id.
    The backend writes with the service key (which bypasses RLS), so every write must be tied
    to this verified user, never to an id the browser sent."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "You are not signed in. Please sign in again.")
    try:
        user = client.auth.get_user(authorization.split(" ", 1)[1].strip()).user
    except Exception:
        user = None
    if not user:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    # Supabase refuses the login too, but AI work must not depend on one dashboard switch.
    if not user.email_confirmed_at:
        raise HTTPException(403, "Please confirm your email first. Open the link we sent you, then log in again.")
    return user.id
