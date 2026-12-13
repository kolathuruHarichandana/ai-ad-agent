"""Tiny in-memory job runner so long video work can report progress.

Jobs live in this server process only: if the backend restarts, running jobs are lost
(already-finished videos are safe in Supabase).
"""
import threading
import time
import traceback
import uuid

from .analysis import AnalysisError
from .media import MediaError

_jobs = {}
_lock = threading.Lock()
MAX_AGE = 2 * 60 * 60  # forget jobs after 2 hours
MAX_PER_USER = 2
MAX_TOTAL = 4  # rendering is heavy, so one server can only do a few at a time


class Busy(Exception):
    """Too many videos are being processed. Safe to show to the user."""


def _cleanup():
    cutoff = time.time() - MAX_AGE
    for jid in [j for j, v in _jobs.items() if v["updated"] < cutoff]:
        _jobs.pop(jid, None)


def check_room(user_id: str):
    """Raises Busy when the user, or the whole server, already has enough running."""
    running = [j for j in _jobs.values() if j["status"] == "running"]
    if sum(j["user_id"] == user_id for j in running) >= MAX_PER_USER:
        raise Busy("You already have videos being processed. Wait for one to finish, then try again.")
    if len(running) >= MAX_TOTAL:
        raise Busy("The server is busy with other videos. Please try again in a few minutes.")


def hold_place(user_id: str) -> str:
    """Counts a file that is still arriving as work in progress. Give the place back with free_place."""
    jid = uuid.uuid4().hex
    with _lock:
        _cleanup()
        check_room(user_id)
        _jobs[jid] = {"id": jid, "user_id": user_id, "kind": "receiving", "status": "running", "progress": 1,
                      "stage": "Receiving", "result": None, "error": None, "updated": time.time()}
    return jid


def free_place(jid: str):
    with _lock:
        _jobs.pop(jid, None)


def start(user_id: str, kind: str, fn):
    """Runs fn(progress) in a background thread. fn returns the job result."""
    jid = uuid.uuid4().hex
    with _lock:
        _cleanup()
        check_room(user_id)
        _jobs[jid] = {"id": jid, "user_id": user_id, "kind": kind, "status": "running", "progress": 1,
                      "stage": "Starting", "result": None, "error": None, "updated": time.time()}

    def progress(pct, stage):
        with _lock:
            j = _jobs.get(jid)
            if j:
                j["progress"] = max(j["progress"], min(99, int(pct)))
                j["stage"] = stage
                j["updated"] = time.time()

    def run():
        try:
            result = fn(progress)
            with _lock:
                _jobs[jid].update(status="done", progress=100, stage="Done", result=result, updated=time.time())
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            # These carry messages written for the user; anything else stays in the server log.
            written_for_users = type(e) in (RuntimeError, MediaError, AnalysisError)
            message = str(e) if written_for_users and str(e) else "Something went wrong on the server. Please try again."
            with _lock:
                _jobs[jid].update(status="error", error=message, updated=time.time())

    threading.Thread(target=run, daemon=True).start()
    return jid


def get(jid: str):
    with _lock:
        j = _jobs.get(jid)
        return dict(j) if j else None
