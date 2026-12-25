"""A small app must not be rejected just because its title differs from its host."""

from app.engine.browser.readiness import PageReadiness, PageSignals, classify_page


def test_simple_page_on_requested_host_is_ready():
    signals = PageSignals(
        requested_url="http://localhost:8090/",
        observed_url="http://localhost:8090/",
        title="Todo List",
        body_text="Todo List. Add the things you need to do today and tick them off.",
        interactive_count=2,
        heading_count=1,
        link_count=1,
    )

    assert classify_page(signals).state is PageReadiness.APPLICATION_READY
