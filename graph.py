from langgraph.graph import StateGraph, END
from state import AdAgentState
from nodes.copywriter import copywriter_node
from nodes.reviewer import reviewer_node

MAX_REVISIONS = 3

def should_continue(state):
    if state['approved']:
        return "end"
    if state['revision_count'] >= MAX_REVISIONS:
        return "end"
    return "revise"

def build_graph():
    workflow = StateGraph(AdAgentState)

    workflow.add_node("copywriter", copywriter_node)
    workflow.add_node("reviewer", reviewer_node)

    workflow.set_entry_point("copywriter")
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