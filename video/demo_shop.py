"""Sunny Bakes: a small demo shop with a broken checkout, for the intro video.

Run: python demo_shop.py [port]. Put an ownership tag in OWNER_TAG_FILE to
show Kova the shop is yours.
"""

import os
import pathlib
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TAG_FILE = pathlib.Path(os.environ.get("OWNER_TAG_FILE", "owner_tag.txt"))

STYLE = """
*{box-sizing:border-box;margin:0}
body{font-family:system-ui,sans-serif;background:#fffaf3;color:#33231a}
header{display:flex;justify-content:space-between;align-items:center;padding:22px 56px}
header b{font-size:24px}nav a{margin-left:28px;color:#33231a;text-decoration:none;font-weight:600}
main{max-width:760px;margin:56px auto;padding:0 24px;text-align:center}
h1{font-size:52px;line-height:1.05;margin-bottom:16px}p{font-size:19px;color:#7a6354;margin-bottom:28px}
.cta{display:inline-block;background:#e0662f;color:#fff;padding:15px 30px;border-radius:99px;text-decoration:none;font-weight:700}
form{max-width:420px;margin:0 auto;display:grid;gap:14px;text-align:left}
label{font-weight:600;font-size:14px}
input,textarea{width:100%;padding:14px 18px;margin-top:6px;border:1px solid #e6d8c8;border-radius:16px;font-size:17px;background:#fff}
button.buy{padding:18px 48px}
button{background:#e0662f;color:#fff;border:0;border-radius:99px;padding:16px;font-size:17px;font-weight:700;cursor:pointer}
.tiles{display:flex;gap:18px;margin-top:52px}.tile{flex:1;background:#fbeedd;border-radius:24px;padding:34px 12px;font-weight:700}
.tile span{display:block;font-size:52px;margin-bottom:10px}
"""


def page(body: str, title: str = "Sunny Bakes") -> str:
    tag = TAG_FILE.read_text().strip() if TAG_FILE.exists() else ""
    return (
        f"<!doctype html><meta charset=utf-8>{tag}<title>{title}</title><style>{STYLE}</style>"
        "<header><b>Sunny Bakes</b><nav><a href='/menu'>Menu</a><a href='/pricing'>Plans</a><a href='/signup'>Sign up</a>"
        "<a href='/contact'>Contact</a></nav></header>"
        f"<main>{body}</main>"
    )


def home() -> str:
    return page(
        "<h1>Fresh bread,<br>at your door.</h1><p>Baked at dawn. Delivered before breakfast.</p>"
        "<a class=cta href='/pricing'>Get weekly bread</a>"
        "<div class=tiles><div class=tile><span>&#127838;</span>Sourdough</div>"
        "<div class=tile><span>&#129360;</span>Croissants</div>"
        "<div class=tile><span>&#129473;</span>Cakes</div></div>"
    )


def menu() -> str:
    return page("<h1>This week</h1><p>Sourdough, rye, croissants and lemon cake.</p>", "Menu")


def pricing() -> str:
    return page(
        "<h1>Weekly bread box</h1><p>One fresh box every Saturday. $24 a week.</p>"
        "<button class=buy onclick=\"fetch('/checkout',{method:'POST'}).then(r=>{if(r.ok)location='/pay'})\">"
        "Buy now</button>",
        "Plans",
    )


def signup() -> str:
    return page(
        "<h1>Get weekly bread</h1><p>Create your account.</p><form method=post action=/signup>"
        "<label>Email<input type=email name=email required></label>"
        "<label>Password<input type=password name=password autocomplete=new-password required></label>"
        "<button>Create account</button></form>",
        "Sign up",
    )


def contact() -> str:
    return page(
        "<h1>Say hello</h1><p>We answer within a day.</p><form method=post action=/contact>"
        "<label>Email<input type=email name=email required></label>"
        "<label>Message<textarea name=message rows=3 required></textarea></label>"
        "<button>Send message</button></form>",
        "Contact",
    )


class Shop(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, code: int, body: str):
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        routes = {"/": home, "/menu": menu, "/pricing": pricing, "/signup": signup, "/contact": contact}
        render = routes.get(self.path.split("?")[0])
        if render:
            return self.send(200, render())
        self.send(404, page("<h1>Page not found</h1>", "404"))

    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        if self.path == "/checkout":
            return self.send(500, page("<h1>Internal Server Error</h1>", "500"))
        self.send(200, page("<h1>Thank you!</h1><p>Your message was sent.</p>", "Sent"))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8093
    ThreadingHTTPServer((os.environ.get("HOST", "127.0.0.1"), port), Shop).serve_forever()
