# Kova

**Know your app still works.** Paste the link to your app. Kova uses it the way a
visitor would and tells you what works, what is broken, and what it needs your
help with. For anything broken you get a prompt to paste into your AI builder.

No account to try it, no scripts to write, and no AI key needed for checks.

## What a check does

- Opens the home page and follows its links.
- Tries the forms it recognises: sign up, log in, contact, subscribe, search.
- Runs a failure a second time before reporting it as broken.
- Sends no form except search until you show the app is yours, by adding a tag
  Kova gives you to your home page.
- Asks before doing anything that creates data.
- For apps proven yours, presses your buy button to see that checkout opens. It
  never enters a card or pays, and never submits delete or payment forms.
- With an email, checks again every day and writes to you when something that
  worked stops working (needs email sending to be set up).

It does not prove your whole app is correct: it covers only what is listed on
the results page.

## Run it yourself

You need [Docker](https://docs.docker.com/get-docker/). Then:

```bash
git clone https://github.com/jayo14/kova.git
cd kova
./scripts/setup.sh
```

Open http://localhost:3000. The script writes `backend/.env` with fresh secrets
the first time and leaves it alone after that. Keep that file: without it, saved
test logins cannot be read.

Everything listens on your own machine only. To check an app, give Kova its
public address: the containers cannot see `localhost` on your computer.

To send emails, add your AWS SES keys and sender address to `backend/.env` and
run the script again.

---

## Manual Local Setup

For local Python and Node development without Docker, see the step-by-step [docs/local-setup.md](docs/local-setup.md) for Windows, macOS, and Linux instructions.

```bash
# Backend
cd backend && python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -e . && playwright install chromium
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Worker (separate terminal - default to concurrency=1 on local dev to prevent CPU/memory contention from multiple Chromium instances)
celery -A app.workers.celery_app worker -B --loglevel=info --concurrency=1 -Q kova-free,kova-pro,kova-enterprise

# Frontend (separate terminal)
cd frontend && npm install && npm run dev
```

---

## End-to-End Smoke Test

Verify your local installation with the automated smoke suite:

```bash
./scripts/smoke/run_smoke.sh
```

This verifies:
- AI provider degradation & failover handling
- S3 / object storage fallbacks
- Database readiness retries
- SSRF prevention & private IP blocking
- Sensitive data redaction in execution logs

For manual walkthrough instructions against a real site, consult [docs/smoke-test.md](docs/smoke-test.md).

---

## Documentation Index

- [Architecture & Runtime Topology](docs/ARCHITECTURE.md)
- [Local Setup (Windows, macOS, Linux)](docs/local-setup.md)
- [Deploy on Pxxl](backend/DEPLOY_PXXL.md)
- [Troubleshooting & Diagnostics](docs/troubleshooting.md)
- [Development & Contributing](docs/development.md)
- [Smoke Test Procedures](docs/smoke-test.md)
- [Security Policy & SSRF Rules](docs/SECURITY.md)

---

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
