from langgraph.graph import StateGraph, END
from state import AdAgentState
from nodes.copywriter import copywriter_node
from nodes.reviewer import reviewer_node
from nodes.strategist import research_node, strategy_node, understand_node

MAX_REVISIONS = 3

def should_continue(state):
    if state['approved']:
        return "end"
    if state['revision_count'] >= MAX_REVISIONS:
        return "end"
    return "revise"

def next_step(node, state):
    """The step that starts when a node finishes, so the user can follow the real progress. None at the end."""
    if node == "reviewer":
        return "copywriter" if should_continue(state) == "revise" else None
    return {"understand": "research", "research": "strategize", "strategize": "copywriter", "copywriter": "reviewer"}[node]

def build_graph():
    workflow = StateGraph(AdAgentState)

    workflow.add_node("understand", understand_node)
    workflow.add_node("research", research_node)
    workflow.add_node("strategize", strategy_node)
    workflow.add_node("copywriter", copywriter_node)
    workflow.add_node("reviewer", reviewer_node)

    workflow.set_entry_point("understand")
    workflow.add_edge("understand", "research")
    workflow.add_edge("research", "strategize")
    workflow.add_edge("strategize", "copywriter")
    workflow.add_edge("copywriter", "reviewer")

    workflow.add_conditional_edges(
        "reviewer",
        should_continue,
        {
            "revise": "copywriter",
            "end": END
        }
    )

    return workflow.compile()