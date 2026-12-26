"""A tiny shop with a dead link, a signup that errors and a dead contact button."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
# Tests set this to the ownership tag the shop's owner would add.
HEAD = {"tag": ""}
def page(b, t="Bloom Studio"): return f"<!doctype html>{HEAD['tag']}<title>{t}</title><h1>{t}</h1>{b}"
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send(self,code,body):
        self.send_response(code); self.send_header("Content-Type","text/html"); self.end_headers(); self.wfile.write(body.encode())
    def do_GET(self):
        p=self.path.split("?")[0]
        if p=="/": self.send(200,page("<p>Fresh flowers delivered daily.</p><a href='/signup'>Sign up</a> <a href='/login'>Log in</a> <a href='/contact'>Contact</a> <a href='/pricing'>Pricing</a>"))
        elif p=="/signup": self.send(200,page("<form method=post action=/signup><input type=email name=email required><input type=password name=password autocomplete=new-password required><button>Create account</button></form>","Sign up"))
        elif p=="/login": self.send(200,page("<form method=post action=/login><input type=email name=email><input type=password name=password><button>Log in</button></form>","Log in"))
        elif p=="/contact": self.send(200,page("<form onsubmit='event.preventDefault()'><input type=email name=email><textarea name=message></textarea><button type=submit>Send message</button></form>","Contact"))
        else: self.send(404,page("Page not found","404"))
    def do_POST(self):
        data=self.rfile.read(int(self.headers.get("content-length",0))).decode()
        if self.path=="/signup": self.send(500,page("Internal Server Error","500"))
        elif "right-pass" in data: self.send(200,page("Welcome back to your dashboard","Dashboard"))
        else: self.send(200,page("<div role=alert>Invalid email or password</div>","Log in"))

