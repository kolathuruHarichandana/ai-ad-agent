from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict
from graph import build_graph
from nodes.regenerate import regenerate_variant

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

agent = build_graph()


class AdRequest(BaseModel):
    brief: str
    platform: str
    niche: str = ""
    focus: str = ""


class RegenerateRequest(BaseModel):
    brief: str
    platform: str
    niche: str = ""
    focus: str = ""
    variant_index: Optional[int] = None
    current_variant: Optional[Dict] = None
    review_feedback: Optional[str] = None


@app.post("/generate-ad")
def generate_ad(request: AdRequest):
    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    initial_state = {
        "brief": combined_brief,
        "platform": request.platform,
        "niche": request.niche or "general",
        "copy_variants": None,
        "selected_copy": None,
        "review": None,
        "review_feedback": None,
        "approved": False,
        "revision_count": 0,
        "research_notes": None,
    }

    final_state = agent.invoke(initial_state)

    return {
        "copy_variants": final_state["copy_variants"],
        "review": final_state["review"],
        "approved": final_state["approved"],
        "revisions_used": final_state["revision_count"],
    }


@app.post("/regenerate-ad")
def regenerate_ad(request: RegenerateRequest):
    combined_brief = request.brief
    if request.focus:
        combined_brief += f" Focus on: {request.focus}."

    try:
        variant, review = regenerate_variant(
            brief=combined_brief,
            platform=request.platform,
            niche=request.niche or "general",
            current_variant=request.current_variant,
            feedback=request.review_feedback,
        )
        return {
            "success": True,
            "variant": variant,
            "review": review,
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
        }


@app.get("/")
def health_check():
    return {"status": "AdCraft AI backend is running"}