#!/usr/bin/env python3
"""
AY Döner & Kebab — bestel- en betaalserver.

Draait volledig op de Python-standaardbibliotheek (Python 3.11+).
Start met:  python3 server.py
"""

from __future__ import annotations

import hmac
import json
import mimetypes
import os
import re
import secrets
import socketserver
import sqlite3
import ssl
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DATA_DIR = BASE_DIR / "data"
MENU_PATH = DATA_DIR / "menu.json"
DB_PATH = DATA_DIR / "aydoner.db"


# ---------------------------------------------------------------------------
# Configuratie
# ---------------------------------------------------------------------------

def load_env() -> None:
    """Lees optioneel een .env-bestand naast server.py."""
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    for raw in env_file.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_env()

mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("application/manifest+json", ".webmanifest")

HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8000"))
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "").rstrip("/")
MOLLIE_API_KEY = os.getenv("MOLLIE_API_KEY", "").strip()
DEMO_MODE = os.getenv("DEMO_MODE", "").lower() in {"1", "true", "yes", "on"} or not MOLLIE_API_KEY
TRUST_PROXY = os.getenv("TRUST_PROXY", "").lower() in {"1", "true", "yes", "on"}
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "").strip()
ADMIN_PASSWORD_GENERATED = False
if not ADMIN_PASSWORD:
    ADMIN_PASSWORD = secrets.token_urlsafe(9)
    ADMIN_PASSWORD_GENERATED = True

AMSTERDAM = ZoneInfo("Europe/Amsterdam")
DUTCH_DAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"]
DUTCH_MONTHS = [
    "januari", "februari", "maart", "april", "mei", "juni",
    "juli", "augustus", "september", "oktober", "november", "december",
]
WEEK_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
PHONE_ALLOWED = re.compile(r"^[0-9+()\s.-]+$")

MAX_BODY = 64 * 1024
MAX_ITEMS = 30
MAX_QTY_PER_ITEM = 10
MAX_ORDER_CENTS = 25000
RATE_LIMIT_WINDOW = 600
RATE_LIMIT_MAX = 8

FINAL_STATUSES = {"paid", "failed", "canceled", "expired", "picked_up"}
MOLLIE_STATUS_MAP = {
    "paid": "paid",
    "failed": "failed",
    "canceled": "canceled",
    "expired": "expired",
    "open": "open",
    "pending": "open",
    "authorized": "open",
}

# ---------------------------------------------------------------------------
# Menu
# ---------------------------------------------------------------------------

with MENU_PATH.open(encoding="utf-8") as fh:
    MENU = json.load(fh)
SHOP = MENU["shop"]
ITEMS: dict[str, dict] = {}
for _category in MENU["categories"]:
    for _item in _category["items"]:
        ITEMS[_item["id"]] = {**_item, "category": _category["name"]}


# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------

def db_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with db_connect() as conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                token TEXT NOT NULL,
                created_at TEXT NOT NULL,
                pickup_at TEXT NOT NULL,
                pickup_date TEXT NOT NULL,
                pickup_label TEXT NOT NULL,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                email TEXT,
                notes TEXT,
                items_json TEXT NOT NULL,
                total_cents INTEGER NOT NULL,
                payment_method TEXT NOT NULL,
                payment_id TEXT,
                status TEXT NOT NULL,
                paid_at TEXT,
                picked_up_at TEXT,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_pickup_date ON orders(pickup_date)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_payment_id ON orders(payment_id)")


def row_to_order(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    order = dict(row)
    try:
        order["items"] = json.loads(order.pop("items_json"))
    except (ValueError, KeyError):
        order["items"] = []
    return order


def get_order(order_id: str) -> dict | None:
    with db_connect() as conn:
        row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    return row_to_order(row)


def get_order_by_payment(payment_id: str) -> dict | None:
    with db_connect() as conn:
        row = conn.execute("SELECT * FROM orders WHERE payment_id = ?", (payment_id,)).fetchone()
    return row_to_order(row)


def insert_order(order: dict) -> None:
    with db_connect() as conn:
        conn.execute(
            """
            INSERT INTO orders (
                id, token, created_at, pickup_at, pickup_date, pickup_label,
                name, phone, email, notes, items_json, total_cents,
                payment_method, payment_id, status, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order["id"], order["token"], order["created_at"], order["pickup_at"],
                order["pickup_date"], order["pickup_label"], order["name"], order["phone"],
                order.get("email"), order.get("notes"), json.dumps(order["items"], ensure_ascii=False),
                order["total_cents"], order["payment_method"], order.get("payment_id"),
                order["status"], order["updated_at"],
            ),
        )


def update_order(order_id: str, **fields) -> None:
    allowed = {"payment_id", "status", "paid_at", "picked_up_at", "updated_at"}
    clean = {k: v for k, v in fields.items() if k in allowed}
    if not clean:
        return
    assignments = ", ".join(f"{key} = ?" for key in clean)
    values = list(clean.values()) + [order_id]
    with db_connect() as conn:
        conn.execute(f"UPDATE orders SET {assignments} WHERE id = ?", values)


def cleanup_old_orders() -> None:
    cutoff = (now_utc() - timedelta(days=365)).isoformat()
    with db_connect() as conn:
        deleted = conn.execute("DELETE FROM orders WHERE created_at < ?", (cutoff,)).rowcount
    if deleted:
        log(f"{deleted} oude bestelling(en) verwijderd (ouder dan 12 maanden).")


def cleanup_loop() -> None:
    while True:
        time.sleep(24 * 60 * 60)
        try:
            cleanup_old_orders()
        except Exception:
            log(traceback.format_exc())


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def log(message: str) -> None:
    stamp = datetime.now(AMSTERDAM).strftime("%H:%M:%S")
    print(f"[{stamp}] {message}", flush=True)


def build_ssl_context() -> ssl.SSLContext:
    """Gebruik een CA-bundel die op deze machine echt bestaat.

    De python.org-build voor macOS heeft soms geen CA-certificaten
    geconfigureerd. Zonder deze fallback werkt een Mollie-betaling lokaal
    niet, terwijl de rest van de site prima draait.
    """
    paths = ssl.get_default_verify_paths()
    candidates = [
        paths.openssl_cafile,
        "/etc/ssl/cert.pem",
        "/private/etc/ssl/cert.pem",
        "/etc/ssl/certs/ca-certificates.crt",
        "/etc/pki/tls/certs/ca-bundle.crt",
        "/usr/local/etc/openssl@3/cert.pem",
        "/opt/homebrew/etc/openssl@3/cert.pem",
    ]
    for cafile in candidates:
        if cafile and Path(cafile).exists():
            try:
                return ssl.create_default_context(cafile=cafile)
            except (OSError, ssl.SSLError):
                continue
    return ssl.create_default_context()


SSL_CONTEXT = build_ssl_context()


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat()


def format_money(cents: int) -> str:
    return f"€ {cents / 100:.2f}".replace(".", ",")


def pickup_label(local_dt: datetime) -> str:
    today = now_utc().astimezone(AMSTERDAM).date()
    target = local_dt.date()
    if target == today:
        prefix = "Vandaag"
    elif target == today + timedelta(days=1):
        prefix = "Morgen"
    else:
        prefix = f"{DUTCH_DAYS[local_dt.weekday()]} {local_dt.day} {DUTCH_MONTHS[local_dt.month - 1]}"
    return f"{prefix}, {local_dt:%H:%M}"


def parse_pickup(raw: str) -> tuple[datetime, datetime]:
    """Valideer ophaalmoment. Retourneert (UTC, lokale Amsterdamse tijd)."""
    if not isinstance(raw, str) or not raw.strip():
        raise ApiError(400, "Kies een ophaaltijd.")
    value = raw.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise ApiError(400, "De ophaaltijd is ongeldig.") from exc
    if parsed.tzinfo is None:
        raise ApiError(400, "De ophaaltijd is ongeldig.")
    local = parsed.astimezone(AMSTERDAM)
    now = now_utc()
    current = now.astimezone(AMSTERDAM)
    if local < now + timedelta(minutes=10):
        raise ApiError(400, "Kies een ophaaltijd die minstens 10 minuten in de toekomst ligt.")
    if local.date() > current.date() + timedelta(days=int(SHOP["pickup"]["maxDays"])):
        raise ApiError(400, "Je kunt maximaal 7 dagen vooruit bestellen.")
    hours = SHOP["week"].get(WEEK_KEYS[local.weekday()])
    if not hours:
        raise ApiError(400, "Op dit moment zijn we gesloten.")
    open_h, open_m = [int(part) for part in hours[0].split(":")]
    close_h, close_m = [int(part) for part in hours[1].split(":")]
    open_dt = local.replace(hour=open_h, minute=open_m, second=0, microsecond=0)
    close_dt = local.replace(hour=close_h, minute=close_m, second=0, microsecond=0)
    last_dt = close_dt - timedelta(minutes=int(SHOP["pickup"]["lastSlotBeforeClose"]))
    if local < open_dt or local > last_dt:
        raise ApiError(
            400,
            f"Kies een tijd tussen {hours[0]} en {last_dt:%H:%M}.",
        )
    if local.minute % 5 != 0:
        raise ApiError(400, "Kies een geldig tijdstip.")
    return local.astimezone(timezone.utc), local


def clean_text(value, max_len: int, field: str, required: bool = True) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ApiError(400, f"{field} is ongeldig.")
    cleaned = "".join(ch for ch in value if ch == "\n" or ch == "\t" or ord(ch) >= 32).strip()
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    if required and len(cleaned) < 2:
        raise ApiError(400, f"Vul je {field.lower()} in.")
    if len(cleaned) > max_len:
        raise ApiError(400, f"{field} is te lang (max. {max_len} tekens).")
    return cleaned


def new_order_id() -> str:
    prefix = now_utc().astimezone(AMSTERDAM).strftime("AY-%y%m%d")
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(10):
        candidate = prefix + "-" + "".join(secrets.choice(alphabet) for _ in range(4))
        if not get_order(candidate):
            return candidate
    raise RuntimeError("Kon geen uniek ordernummer maken.")


def client_ip(handler: BaseHTTPRequestHandler) -> str:
    if TRUST_PROXY:
        forwarded = handler.headers.get("X-Forwarded-For", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return handler.client_address[0]


_rate_lock = threading.Lock()
_rate_buckets: dict[str, list[float]] = {}


def rate_limited(ip: str) -> bool:
    now = time.time()
    with _rate_lock:
        bucket = [stamp for stamp in _rate_buckets.get(ip, []) if now - stamp < RATE_LIMIT_WINDOW]
        if len(bucket) >= RATE_LIMIT_MAX:
            _rate_buckets[ip] = bucket
            return True
        bucket.append(now)
        _rate_buckets[ip] = bucket
        if len(_rate_buckets) > 2000:
            for key in list(_rate_buckets):
                if not _rate_buckets[key]:
                    del _rate_buckets[key]
    return False


# ---------------------------------------------------------------------------
# Mollie
# ---------------------------------------------------------------------------

class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class PaymentError(Exception):
    pass


def mollie_request(method: str, path: str, payload: dict | None = None) -> dict:
    if not MOLLIE_API_KEY:
        raise PaymentError("Geen Mollie API-sleutel ingesteld.")
    url = "https://api.mollie.com/v2" + path
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(url, data=body, method=method)
    request.add_header("Authorization", f"Bearer {MOLLIE_API_KEY}")
    request.add_header("Accept", "application/json")
    request.add_header("User-Agent", "AYDonerWebsite/1.0")
    if body is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=25, context=SSL_CONTEXT) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:1000]
        log(f"Mollie API-fout {exc.code} op {path}: {detail}")
        raise PaymentError("De betaalprovider gaf een fout terug.") from exc
    except urllib.error.URLError as exc:
        log(f"Mollie netwerkfout op {path}: {exc}")
        raise PaymentError("De betaalprovider is tijdelijk niet bereikbaar.") from exc


def create_mollie_payment(order: dict, redirect_url: str, webhook_url: str | None) -> dict:
    payload = {
        "amount": {"currency": "EUR", "value": f"{order['total_cents'] / 100:.2f}"},
        "description": f"AY Döner bestelling {order['id']}",
        "redirectUrl": redirect_url,
        "method": order["payment_method"],
        "locale": "nl_NL",
        "metadata": {"order_id": order["id"]},
    }
    if webhook_url:
        payload["webhookUrl"] = webhook_url
    return mollie_request("POST", "/payments", payload)


def fetch_mollie_payment(payment_id: str) -> dict:
    return mollie_request("GET", f"/payments/{urllib.parse.quote(payment_id)}")


def refresh_order_status(order: dict) -> dict:
    if DEMO_MODE or not order.get("payment_id") or order["status"] in FINAL_STATUSES:
        return order
    try:
        payment = fetch_mollie_payment(order["payment_id"])
    except PaymentError:
        return order
    new_status = MOLLIE_STATUS_MAP.get(payment.get("status", ""), order["status"])
    if new_status != order["status"]:
        fields = {"status": new_status, "updated_at": iso_utc(now_utc())}
        if new_status == "paid":
            fields["paid_at"] = iso_utc(now_utc())
        update_order(order["id"], **fields)
        log(f"Order {order['id']} → {new_status} (Mollie {payment.get('status')})")
        order = get_order(order["id"]) or order
    return order


# ---------------------------------------------------------------------------
# Orderverwerking
# ---------------------------------------------------------------------------

def parse_order_payload(payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise ApiError(400, "Ongeldige aanvraag.")

    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        raise ApiError(400, "Je winkelmandje is leeg.")
    counts: dict[str, int] = {}
    for line in raw_items:
        if not isinstance(line, dict):
            raise ApiError(400, "Ongeldige bestelling.")
        item_id = line.get("id")
        qty = line.get("qty")
        if item_id not in ITEMS:
            raise ApiError(400, "Een product in je bestelling bestaat niet meer.")
        if isinstance(qty, bool) or not isinstance(qty, int) or qty < 1 or qty > MAX_QTY_PER_ITEM:
            raise ApiError(400, "Ongeldig aantal. Kies tussen 1 en 10 per product.")
        counts[item_id] = counts.get(item_id, 0) + qty
    if sum(counts.values()) > MAX_ITEMS:
        raise ApiError(400, f"Maximaal {MAX_ITEMS} producten per bestelling. Bel ons voor grotere bestellingen.")

    lines = []
    total = 0
    for item_id, qty in counts.items():
        item = ITEMS[item_id]
        line_total = item["price"] * qty
        total += line_total
        lines.append({
            "id": item_id,
            "name": item["name"],
            "priceCents": item["price"],
            "qty": qty,
            "lineTotalCents": line_total,
        })
    if total > MAX_ORDER_CENTS:
        raise ApiError(400, "Het bedrag is te hoog voor een online bestelling. Bel ons even voor een grote bestelling.")

    name = clean_text(payload.get("name"), 80, "Naam")
    phone = clean_text(payload.get("phone"), 30, "Telefoonnummer")
    phone_digits = re.sub(r"\D", "", phone)
    if not PHONE_ALLOWED.match(phone) or len(phone_digits) < 7:
        raise ApiError(400, "Vul een geldig telefoonnummer in.")
    email = clean_text(payload.get("email"), 120, "E-mailadres", required=False)
    if email and not EMAIL_RE.match(email):
        raise ApiError(400, "Vul een geldig e-mailadres in.")
    notes = clean_text(payload.get("notes"), 500, "Opmerking", required=False)

    payment_method = payload.get("paymentMethod")
    if payment_method not in {"ideal", "creditcard"}:
        raise ApiError(400, "Kies een betaalmethode.")
    if payload.get("terms") is not True:
        raise ApiError(400, "Je moet akkoord gaan met de voorwaarden.")

    pickup_at, pickup_local = parse_pickup(payload.get("pickup"))
    created = now_utc()
    return {
        "id": new_order_id(),
        "token": secrets.token_urlsafe(24),
        "created_at": iso_utc(created),
        "pickup_at": iso_utc(pickup_at),
        "pickup_date": pickup_local.date().isoformat(),
        "pickup_label": pickup_label(pickup_local),
        "name": name,
        "phone": phone,
        "email": email or None,
        "notes": notes or None,
        "items": lines,
        "total_cents": total,
        "payment_method": payment_method,
        "payment_id": None,
        "status": "open",
        "updated_at": iso_utc(created),
    }


def base_url(handler: BaseHTTPRequestHandler) -> str:
    if PUBLIC_BASE_URL:
        return PUBLIC_BASE_URL
    scheme = handler.headers.get("X-Forwarded-Proto", "http").split(",")[0].strip() or "http"
    host = handler.headers.get("Host") or f"localhost:{PORT}"
    return f"{scheme}://{host}"


def webhook_url_for(handler: BaseHTTPRequestHandler) -> str | None:
    base = base_url(handler)
    if not base.startswith("https://"):
        return None
    if "localhost" in base or "127.0.0.1" in base:
        return None
    return base + "/api/webhook/mollie"


def current_pickup_label(order: dict) -> str:
    """Toon 'Vandaag'/'Morgen' op basis van het moment van bekijken."""
    try:
        local = datetime.fromisoformat(order["pickup_at"]).astimezone(AMSTERDAM)
        return pickup_label(local)
    except (ValueError, TypeError):
        return order.get("pickup_label", "")


def public_order(order: dict) -> dict:
    return {
        "id": order["id"],
        "status": order["status"],
        "createdAt": order["created_at"],
        "pickupAt": order["pickup_at"],
        "pickupLabel": current_pickup_label(order),
        "name": order["name"],
        "notes": order.get("notes"),
        "items": order["items"],
        "totalCents": order["total_cents"],
        "paymentMethod": order["payment_method"],
        "paidAt": order.get("paid_at"),
    }


def admin_order(order: dict) -> dict:
    data = public_order(order)
    data.update({
        "phone": order["phone"],
        "email": order.get("email"),
        "pickedUpAt": order.get("picked_up_at"),
        "paymentId": order.get("payment_id"),
    })
    return data


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------

CLEAN_ROUTES = {
    "/": "index.html",
    "/menu": "menu.html",
    "/bestellen": "checkout.html",
    "/checkout": "checkout.html",
    "/bedankt": "bedankt.html",
    "/betaal-demo": "betaal-demo.html",
    "/admin": "admin.html",
    "/variant-2": "variant-2.html",
    "/variant-3": "variant-3.html",
    "/privacy": "privacy.html",
    "/voorwaarden": "voorwaarden.html",
    "/contact": "contact.html",
}

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def server_bind(self) -> None:
        # HTTPServer.server_bind() doet een reverse-DNS-lookup die op sommige
        # machines minutenlang kan hangen. Die hebben we hier niet nodig.
        socketserver.TCPServer.server_bind(self)
        self.server_name = HOST
        self.server_port = self.server_address[1]


class Handler(BaseHTTPRequestHandler):
    server_version = "AYDoner/1.0"
    protocol_version = "HTTP/1.1"

    # ----- generic responses -------------------------------------------------

    def send_bytes(self, status: int, data: bytes, content_type: str, extra: dict | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        if extra:
            for key, value in extra.items():
                self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def send_json(self, status: int, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_bytes(status, data, "application/json; charset=utf-8", {
            "Cache-Control": "no-store",
        })

    def send_error_json(self, status: int, message: str) -> None:
        self.send_json(status, {"error": message})

    def read_body(self) -> bytes:
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
        except ValueError as exc:
            raise ApiError(400, "Ongeldige aanvraag.") from exc
        if length < 0 or length > MAX_BODY:
            raise ApiError(413, "De aanvraag is te groot.")
        return self.rfile.read(length) if length else b""

    def read_json(self) -> dict:
        raw = self.read_body()
        if not raw:
            raise ApiError(400, "Lege aanvraag.")
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ApiError(400, "Ongeldige aanvraag.") from exc
        if not isinstance(data, dict):
            raise ApiError(400, "Ongeldige aanvraag.")
        return data

    # ----- routing -----------------------------------------------------------

    def do_GET(self) -> None:
        self.dispatch("GET")

    def do_POST(self) -> None:
        self.dispatch("POST")

    def do_HEAD(self) -> None:
        self.dispatch("GET")

    def dispatch(self, method: str) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)
        query = urllib.parse.parse_qs(parsed.query)
        try:
            if path == "/health":
                self.send_json(200, {"ok": True})
                return
            if path.startswith("/api/"):
                if method == "GET":
                    self.handle_api_get(path, query)
                elif method == "POST":
                    self.handle_api_post(path, query)
                else:
                    self.send_error_json(405, "Methode niet toegestaan.")
                return
            if method != "GET":
                self.send_error_json(405, "Methode niet toegestaan.")
                return
            self.serve_static(path)
        except ApiError as exc:
            self.send_error_json(exc.status, exc.message)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            log(traceback.format_exc())
            self.send_error_json(500, "Er ging iets mis. Probeer het opnieuw of bel ons.")

    # ----- API GET -----------------------------------------------------------

    def handle_api_get(self, path: str, query: dict) -> None:
        if path == "/api/menu":
            self.send_json(200, MENU)
            return
        if path == "/api/config":
            self.send_json(200, {
                "demo": DEMO_MODE,
                "shop": {
                    "name": SHOP["name"],
                    "phone": SHOP["phone"],
                    "street": SHOP["street"],
                    "postcode": SHOP["postcode"],
                    "city": SHOP["city"],
                },
                "maxOrderCents": MAX_ORDER_CENTS,
            })
            return
        if path == "/api/health":
            self.send_json(200, {"ok": True, "demo": DEMO_MODE})
            return

        match = re.fullmatch(r"/api/orders/([A-Za-z0-9-]+)", path)
        if match:
            order_id = match.group(1)
            token = (query.get("token") or [""])[0]
            order = get_order(order_id)
            if not order or not token or not hmac.compare_digest(token, order["token"]):
                raise ApiError(404, "Bestelling niet gevonden.")
            order = refresh_order_status(order)
            self.send_json(200, {"order": public_order(order), "demo": DEMO_MODE})
            return

        if path == "/api/admin/orders":
            self.require_admin()
            day = (query.get("date") or [""])[0]
            if day:
                try:
                    date.fromisoformat(day)
                except ValueError as exc:
                    raise ApiError(400, "Ongeldige datum.") from exc
            else:
                day = now_utc().astimezone(AMSTERDAM).date().isoformat()
            with db_connect() as conn:
                rows = conn.execute(
                    "SELECT * FROM orders WHERE pickup_date = ? ORDER BY pickup_at ASC, created_at ASC",
                    (day,),
                ).fetchall()
            orders = [row_to_order(row) for row in rows]
            paid_orders = [o for o in orders if o["status"] in {"paid", "picked_up"}]
            revenue = sum(o["total_cents"] for o in paid_orders)
            self.send_json(200, {
                "date": day,
                "orders": [admin_order(o) for o in orders],
                "summary": {
                    "count": len(orders),
                    "paidCount": len(paid_orders),
                    "openCount": sum(1 for o in orders if o["status"] == "open"),
                    "pickedUpCount": sum(1 for o in orders if o["status"] == "picked_up"),
                    "revenueCents": revenue,
                },
            })
            return

        if path.startswith("/api/"):
            raise ApiError(404, "API-route niet gevonden.")
        self.send_error_json(404, "Niet gevonden.")

    # ----- API POST ----------------------------------------------------------

    def handle_api_post(self, path: str, query: dict) -> None:
        if path == "/api/orders":
            if rate_limited(client_ip(self)):
                raise ApiError(429, "Te veel bestellingen achter elkaar. Probeer het over een paar minuten opnieuw.")
            payload = self.read_json()
            if payload.get("company"):
                raise ApiError(400, "Ongeldige aanvraag.")
            order = parse_order_payload(payload)
            base = base_url(self)
            status_url = f"{base}/bedankt?order={urllib.parse.quote(order['id'])}&token={urllib.parse.quote(order['token'])}"

            if DEMO_MODE:
                checkout_url = f"{base}/betaal-demo?order={urllib.parse.quote(order['id'])}&token={urllib.parse.quote(order['token'])}"
            else:
                try:
                    payment = create_mollie_payment(order, status_url, webhook_url_for(self))
                except PaymentError as exc:
                    log(f"Betaling starten mislukt voor order {order['id']}: {exc}")
                    raise ApiError(502, "De betaling kon niet worden gestart. Probeer het opnieuw of bel ons.") from exc
                checkout_url = (payment.get("_links", {}).get("checkout", {}) or {}).get("href")
                order["payment_id"] = payment.get("id")
                order["status"] = "open"
                if not checkout_url:
                    log(f"Mollie gaf geen checkout-URL terug voor order {order['id']}: {payment}")
                    raise ApiError(502, "De betaling kon niet worden gestart. Probeer het opnieuw of bel ons.")
            insert_order(order)
            log(f"Nieuwe bestelling {order['id']} — {format_money(order['total_cents'])} — ophalen {order['pickup_label']} — {order['payment_method']}")
            self.send_json(201, {
                "orderId": order["id"],
                "token": order["token"],
                "checkoutUrl": checkout_url,
                "demo": DEMO_MODE,
            })
            return

        if path == "/api/mock/pay":
            if not DEMO_MODE:
                raise ApiError(404, "Niet gevonden.")
            payload = self.read_json()
            order_id = payload.get("orderId")
            token = payload.get("token")
            order = get_order(order_id) if isinstance(order_id, str) else None
            if not order or not token or not hmac.compare_digest(str(token), order["token"]):
                raise ApiError(404, "Bestelling niet gevonden.")
            if order["status"] == "open":
                update_order(order["id"], status="paid", paid_at=iso_utc(now_utc()), updated_at=iso_utc(now_utc()))
                log(f"DEMO betaling ontvangen voor {order['id']}")
            self.send_json(200, {"ok": True})
            return

        if path == "/api/webhook/mollie":
            raw = self.read_body()
            form = urllib.parse.parse_qs(raw.decode("utf-8", "replace"))
            payment_id = (form.get("id") or [""])[0]
            if not payment_id:
                raise ApiError(400, "Geen payment-id.")
            try:
                payment = fetch_mollie_payment(payment_id)
            except PaymentError as exc:
                raise ApiError(500, "Kon betaling niet ophalen.") from exc
            order = get_order_by_payment(payment_id)
            if not order:
                log(f"Webhook voor onbekende betaling {payment_id}")
                self.send_json(200, {"ok": True})
                return
            status = MOLLIE_STATUS_MAP.get(payment.get("status", ""), order["status"])
            if status != order["status"]:
                fields = {"status": status, "updated_at": iso_utc(now_utc())}
                if status == "paid":
                    fields["paid_at"] = iso_utc(now_utc())
                update_order(order["id"], **fields)
                log(f"Order {order['id']} → {status} via webhook")
            self.send_json(200, {"ok": True})
            return

        match = re.fullmatch(r"/api/admin/orders/([A-Za-z0-9-]+)/status", path)
        if match:
            self.require_admin()
            payload = self.read_json()
            new_status = payload.get("status")
            if new_status not in {"paid", "picked_up"}:
                raise ApiError(400, "Ongeldige status.")
            order = get_order(match.group(1))
            if not order:
                raise ApiError(404, "Bestelling niet gevonden.")
            if new_status == "picked_up" and order["status"] != "paid":
                raise ApiError(409, "Alleen betaalde bestellingen kunnen op afgehaald worden gezet.")
            if new_status == "paid" and order["status"] != "picked_up":
                raise ApiError(409, "Deze bestelling kan niet naar betaald worden gezet.")
            fields = {"status": new_status, "updated_at": iso_utc(now_utc())}
            if new_status == "picked_up":
                fields["picked_up_at"] = iso_utc(now_utc())
            else:
                fields["picked_up_at"] = None
            update_order(order["id"], **fields)
            self.send_json(200, {"ok": True, "order": admin_order(get_order(order["id"]))})
            return

        raise ApiError(404, "API-route niet gevonden.")

    def require_admin(self) -> None:
        supplied = self.headers.get("X-Admin-Key", "")
        if not supplied or not hmac.compare_digest(supplied, ADMIN_PASSWORD):
            raise ApiError(401, "Onjuist wachtwoord.")

    # ----- static files ------------------------------------------------------

    def serve_static(self, path: str) -> None:
        rel = CLEAN_ROUTES.get(path)
        if rel is None:
            rel = path.lstrip("/") or "index.html"
        if any(part.startswith(".") for part in Path(rel).parts):
            raise ApiError(404, "Niet gevonden.")
        candidate = (PUBLIC_DIR / rel).resolve()
        try:
            candidate.relative_to(PUBLIC_DIR.resolve())
        except ValueError:
            raise ApiError(404, "Niet gevonden.")
        if candidate.is_dir():
            candidate = candidate / "index.html"
        if not candidate.exists() and not candidate.suffix:
            candidate = candidate.with_suffix(".html")
        if not candidate.exists() or not candidate.is_file():
            self.serve_404()
            return

        content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        if candidate.suffix == ".html":
            raw = candidate.read_text(encoding="utf-8")
            nonce = secrets.token_hex(16)
            raw = raw.replace("{{CSP_NONCE}}", nonce)
            csp = (
                "default-src 'self'; "
                f"script-src 'self' 'nonce-{nonce}'; "
                "style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data:; "
                "font-src 'self'; "
                "connect-src 'self'; "
                "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
            )
            self.send_bytes(200, raw.encode("utf-8"), "text/html; charset=utf-8", {
                "Cache-Control": "no-cache",
                "Content-Security-Policy": csp,
            })
            return

        if candidate.suffix in {".woff2", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".ico"}:
            cache = "public, max-age=86400"
        elif candidate.suffix in {".css", ".js"}:
            cache = "no-cache"
        else:
            cache = "public, max-age=3600"
        try:
            data = candidate.read_bytes()
        except OSError:
            self.serve_404()
            return
        self.send_bytes(200, data, content_type, {"Cache-Control": cache})

    def serve_404(self) -> None:
        page = PUBLIC_DIR / "404.html"
        if page.exists():
            self.send_bytes(404, page.read_bytes(), "text/html; charset=utf-8", {"Cache-Control": "no-store"})
        else:
            self.send_bytes(404, b"Pagina niet gevonden", "text/plain; charset=utf-8")

    def log_message(self, fmt: str, *args) -> None:
        message = fmt % args
        message = re.sub(r"(token=)[^&\s]+", r"\1***", message)
        log(f"{self.client_address[0]} — {message}")


def main() -> None:
    init_db()
    cleanup_old_orders()
    threading.Thread(target=cleanup_loop, daemon=True).start()

    log("AY Döner & Kebab — server gestart")
    log(f"Lokaal: http://localhost:{PORT}")
    if PUBLIC_BASE_URL:
        log(f"Publieke URL: {PUBLIC_BASE_URL}")
    if DEMO_MODE:
        log("DEMO-modus: betalingen worden nagebootst. Stel MOLLIE_API_KEY in voor echte betalingen.")
    else:
        log("Mollie-modus: echte betalingen via iDEAL en creditcard.")
    log(f"Admin: http://localhost:{PORT}/admin")
    if ADMIN_PASSWORD_GENERATED:
        log(f"Tijdelijk admin-wachtwoord: {ADMIN_PASSWORD}")
        log("Stel ADMIN_PASSWORD in je .env in om dit vast te leggen.")
    log("Stop de server met Ctrl+C.")

    server = Server((HOST, PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log("Server gestopt.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
