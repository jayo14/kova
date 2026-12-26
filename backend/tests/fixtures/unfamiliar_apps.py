"""Small apps laid out the way real ones are, where nothing is where you first look.

Each one hides something a person would still find in a minute: behind a menu,
a cookie banner, a button, a second step or a label they were not expecting.
"""

import threading
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = "owner-token"
TAG = f'<meta name="kova-verification" content="{TOKEN}">'
CARD = "<h1>Checkout</h1><input autocomplete=cc-number><button>Pay $12</button>"


def post(path: str, then: str) -> str:
    return f"onclick=\"fetch('{path}',{{method:'POST'}}).then(r=>{{if(r.ok)location='{then}'}})\""


BUY = f"<button {post('/session', '/checkout')}>Buy now</button>"
SIGNUP_FIELDS = (
    "<form method=post action=/signup><input type=email name=email required>"
    "<input type=password name=password autocomplete=new-password required><button>Create account</button></form>"
)

# A cookie wall covers the page, and the plans hide inside a collapsed menu.
BANNER_AND_MENU = {
    "/": (
        "<h1>Ledger</h1><p>Books that balance themselves.</p>"
        "<button aria-label='Open menu' aria-expanded=false onclick=\"document.querySelector('#m').hidden=false\">=</button>"
        "<div id=m hidden><a href='/offer'>Pricing</a></div>"
        "<div id=c style='position:fixed;inset:0;background:#fff8;z-index:9'><div>We use cookies."
        "<button onclick=\"document.querySelector('#c').remove()\">Reject all</button></div></div>"
    ),
    "/offer": f"<h1>One plan</h1><p>$12 a month</p>{BUY}",
    "/checkout": CARD,
}

# Sign up only exists after pressing a button: there is no link to follow.
BUTTON_OPENS_FORM = {
    "/": (
        "<h1>Habit</h1><p>Small steps, daily.</p>"
        "<button onclick=\"document.querySelector('#d').hidden=false\">Get started</button>"
        f"<div id=d hidden role=dialog><h2>Create your account</h2>{SIGNUP_FIELDS}</div>"
    ),
}

# A shop: product, then basket, then checkout. None of the links say "buy".
BASKET = {
    "/": "<h1>Clay &amp; Co</h1><p>Hand thrown.</p><a href='/c/mugs'>Mugs</a> <a href='/about'>Our story</a>",
    "/about": "<h1>Our story</h1><p>A small studio.</p>",
    "/c/mugs": "<h1>Mugs</h1><a href='/p/blue'>Blue mug, $18</a>",
    "/p/blue": f"<h1>Blue mug</h1><p>$18</p><button {post('/cart', '/basket')}>Add to cart</button>",
    "/basket": f"<h1>Your basket</h1><p>Blue mug $18</p><button {post('/session', '/checkout')}>Proceed to checkout</button>",
    "/checkout": CARD,
}

# Paid membership under a name of its own, with a price and a vague button.
MEMBERSHIP = {
    "/": "<h1>Night Owls</h1><p>A reading club.</p><footer><a href='/circle'>Membership</a></footer>",
    "/circle": (
        "<h1>The circle</h1><div class=card><h3>Member</h3><p>$7 / month</p>"
        f"<button {post('/session', '/checkout')}>Get started</button></div>"
    ),
    "/checkout": CARD,
}

# Email first, password on the next step, and the way in is two pages deep.
TWO_STEP_LOGIN = {
    "/": "<h1>Fleet</h1><p>Know where your vans are.</p><a href='/start'>Start here</a>",
    "/start": "<h1>Welcome</h1><p>Already with us?</p><a href='/access'>Sign in to your workspace</a>",
    "/access": (
        "<h1>Sign in</h1><form onsubmit=\"event.preventDefault();this.hidden=true;"
        "document.querySelector('#two').hidden=false\"><input type=email name=email required>"
        "<button>Continue</button></form>"
        "<form id=two hidden method=post action=/login><input type=password name=password required>"
        "<button>Sign in</button></form>"
    ),
}

# A single-page app: navigation is buttons, not links.
BUTTON_NAV = {
    "/": (
        "<nav><button onclick=\"show('p')\">Pricing</button><button onclick=\"show('t')\">Contact us</button></nav>"
        "<main id=v><h1>Pulse</h1><p>Uptime for tiny teams.</p></main>"
        "<template id=p><h1>Pricing</h1><p>$9 a month</p><button "
        f"{post('/session', '/checkout')}>Upgrade to Pro</button></template>"
        "<template id=t><h1>Talk to us</h1><form method=post action=/contact><input type=email name=email required>"
        "<textarea name=message required></textarea><button>Send</button></form></template>"
        "<script>function show(i){document.querySelector('#v').innerHTML=document.getElementById(i).innerHTML}</script>"
    ),
    "/checkout": CARD,
}


class App(BaseHTTPRequestHandler):
    pages: dict[str, str] = {}
    posts: list[str] = []

    def log_message(self, *args):
        pass

    def send(self, code: int, body: str):
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(f"<!doctype html><meta charset=utf-8>{TAG}<title>App</title>{body}".encode())

    def do_GET(self):
        body = self.pages.get(self.path.split("?")[0])
        self.send(*((200, body) if body else (404, "<h1>Page not found</h1>")))

    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        self.posts.append(self.path)
        self.send(200, "<h1>Thank you</h1><p>Welcome to your dashboard.</p>")


@contextmanager
def serve(pages: dict[str, str]):
    """Run one app; yields its address and the list of writes it receives."""
    handler = type("Served", (App,), {"pages": pages, "posts": []})
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/", handler.posts
    finally:
        server.shutdown()
