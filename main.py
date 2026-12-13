from graph import build_graph

app = build_graph()

print("=== Ad Agent Setup ===")
brief = input("Enter your product/brand brief: ")
platform = input("Enter platform (Instagram/YouTube/TikTok): ")
niche = input("Enter creator niche (e.g. beauty, fitness, tech): ")

initial_state = {
    "brief": brief,
    "platform": platform,
    "niche": niche,
    "copy_variants": None,
    "selected_copy": None,
    "review_feedback": None,
    "approved": False,
    "revision_count": 0,
    "content_notes": None,
    "research_notes": None,
    "strategy": None
}

final_state = app.invoke(initial_state)

print("\n=== FINAL COPY VARIANTS ===")
print(final_state['copy_variants'])
print("\n=== FINAL REVIEW ===")
print(final_state['review_feedback'])
print("\nApproved:", final_state['approved'])
print("Revisions used:", final_state['revision_count'])