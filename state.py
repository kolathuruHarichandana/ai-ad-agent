from typing import TypedDict, List, Optional, Dict

class AdAgentState(TypedDict):
    brief: str
    platform: str
    niche: str
    research_notes: Optional[str]
    copy_variants: Optional[List[Dict]]
    selected_copy: Optional[str]
    review: Optional[Dict]
    review_feedback: Optional[str]
    approved: bool
    revision_count: int