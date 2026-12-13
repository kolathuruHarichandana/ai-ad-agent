from typing import TypedDict, List, Optional, Dict

class AdAgentState(TypedDict):
    brief: str
    platform: str
    niche: str
    content_notes: Optional[Dict]
    research_notes: Optional[Dict]
    strategy: Optional[Dict]
    copy_variants: Optional[List[Dict]]
    selected_copy: Optional[str]
    review: Optional[Dict]
    review_feedback: Optional[str]
    approved: bool
    revision_count: int