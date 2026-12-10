"""Seed realistic demo data for the six local demo roles (development only).

Uses the public API with demo tokens, so every business rule, audit entry and
permission check runs exactly as it does in the real product.

    python scripts/seed_demo_data.py [--api http://127.0.0.1:8000]

Needs HMORE_DEMO_AUTH=true + ENVIRONMENT=development on the API. Safe to re-run:
it skips when the demo organisation already has tenants.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx

ROLES = {
    "super": "super_admin",
    "admin": "organisation_admin",
    "landlord": "landlord",
    "tenant": "tenant",
    "worker": "support_worker",
    "contractor": "maintenance_contractor",
}

failures: list[str] = []


class Api:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")
        self.client = httpx.Client(timeout=60)
        self.tokens: dict[str, str] = {}
        self.ids: dict[str, str] = {}

    def login(self, key: str) -> None:
        r = self.client.post(f"{self.base}/api/v1/auth/demo/login", json={"role": ROLES[key]})
        r.raise_for_status()
        body = r.json()
        self.tokens[key] = body["access_token"]
        self.ids[key] = body["user_id"]

    def call(self, who: str, method: str, path: str, body: Any = None, label: str = "") -> Any:
        r = self.client.request(
            method,
            f"{self.base}/api/v1{path}",
            json=body,
            headers={"Authorization": f"Bearer {self.tokens[who]}"},
        )
        if r.status_code >= 400:
            msg = f"{method} {path} as {who} -> {r.status_code} {r.text[:240]}"
            failures.append(f"{label or path}: {msg}")
            print(f"  ! {label or path}: {r.status_code} {r.text[:160]}")
            return None
        try:
            return r.json()
        except ValueError:
            return None


def second_worker() -> str | None:
    """Grant a colleague Support Worker role via the identity bootstrap CLI and return the user id."""
    root = Path(__file__).resolve().parents[1] / "apps" / "api"
    env = {**os.environ, "PYTHONPATH": str(root)}
    result = subprocess.run(
        [sys.executable, "scripts/bootstrap_identity.py", "grant-org-role", "--email", "sam.worker@example.com", "--role", "support_worker", "--org-slug", "demo-housing"],
        cwd=root,
        env=env,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        failures.append(f"second support worker: {result.stderr[-200:]}")
        return None
    try:
        return json.loads(result.stdout[result.stdout.index("{") :])["user_id"]
    except (ValueError, KeyError):
        return None


def seed_ops(api: Api) -> None:
    """Incidents, handovers, shifts, visits and tasks. Independent of the core seed; skips if present."""
    found = api.call("admin", "GET", "/incidents?page_size=1")
    if found and found.get("total", 0) > 0:
        print("Operational data already present; skipping.")
        return
    people = {t["full_name"]: t for t in (api.call("admin", "GET", "/tenants?page_size=100") or {}).get("items", [])}
    props = {p["name"]: p["id"] for p in (api.call("admin", "GET", "/properties?page_size=100") or {}).get("items", [])}
    ali = people.get("Ali Hassan", {}).get("id")
    liam = people.get("Liam Walker", {}).get("id")
    daniel = people.get("Daniel Price", {}).get("id")
    elm = props.get("Elm Road House")
    now = datetime.now(timezone.utc)

    if elm:
        api.call("worker", "POST", "/incidents", {"title": "Fire alarm triggered by cooking", "category": "safety", "description": "Smoke alarm went off on the first floor after toast burned. No fire; alarm reset by staff.", "occurred_at": (now - timedelta(days=1)).isoformat(), "property_id": elm, "tenant_id": liam, "location": "First floor kitchen", "severity": "low", "immediate_actions": "Windows opened, alarm reset, tenant reminded about kitchen safety.", "submit": True}, label="incident alarm")
        api.call("worker", "POST", "/incidents", {"title": "Argument between residents", "category": "behaviour", "description": "Verbal disagreement about noise in the shared lounge. Resolved after staff mediated.", "occurred_at": (now - timedelta(hours=6)).isoformat(), "property_id": elm, "severity": "normal", "immediate_actions": "Staff mediated; both residents calm.", "submit": True}, label="incident argument")

    # Handovers go from one Support Worker to another, so create a second worker (local CLI, dev only).
    colleague = second_worker()
    if daniel and colleague:
        api.call("worker", "POST", "/handovers", {"tenant_id": daniel, "recipient_user_id": colleague, "summary": "Daniel's heating is still broken; he is staying warm with a heater from reception.", "case_updates": "Contractor booked for tomorrow morning.", "outstanding_tasks": "Confirm repair completed.", "follow_up_actions": "Check on Daniel after the visit.", "priority": "high", "submit": True}, label="handover daniel")
    if ali and colleague:
        api.call("worker", "POST", "/handovers", {"tenant_id": ali, "recipient_user_id": colleague, "summary": "Ali is making good progress on his CV. Water leak repair booked.", "case_updates": "Forklift funding form still to send.", "priority": "normal", "submit": True}, label="handover ali")

    start = now.replace(hour=9, minute=0, second=0, microsecond=0)
    for offset in range(0, 5):
        day = start + timedelta(days=offset)
        api.call("admin", "POST", "/shifts", {"staff_user_id": api.ids["worker"], "shift_date": day.date().isoformat(), "starts_at": day.isoformat(), "ends_at": (day + timedelta(hours=8)).isoformat(), "timezone": "Europe/London", "shift_type": "day", "location": "Elm Road House", "notes": "Day shift"}, label=f"shift +{offset}")

    for tenant, when, purpose in [
        (ali, start + timedelta(hours=2), "Keywork session: CV and forklift course"),
        (liam, start + timedelta(hours=5), "Weekly welfare check"),
        (daniel, start + timedelta(days=1, hours=1), "Check heating repair"),
    ]:
        if tenant:
            api.call("admin", "POST", "/visits", {"tenant_id": tenant, "assigned_staff_user_id": api.ids["worker"], "scheduled_at": when.isoformat(), "expected_duration_minutes": 45, "timezone": "Europe/London", "visit_type": "support", "purpose": purpose, "location": "Elm Road House"}, label=f"visit {purpose}")

    for title, tenant, prio, due in [
        ("Send forklift funding form for Ali", ali, "normal", now + timedelta(days=2)),
        ("Follow up with contractor about Daniel's heating", daniel, "high", now + timedelta(days=1)),
        ("Update Liam's support plan notes", liam, "low", now + timedelta(days=5)),
    ]:
        body = {"title": title, "assigned_user_id": api.ids["worker"], "priority": prio, "due_at": due.isoformat()}
        if tenant:
            body["tenant_id"] = tenant
        api.call("admin", "POST", "/tasks", body, label=f"task {title}")
    print("Operational data seeded (incidents, handovers, shifts, visits, tasks).")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    args = ap.parse_args()
    api = Api(args.api)
    for key in ROLES:
        api.login(key)
    print("Logged in as all six demo roles.")

    existing = api.call("admin", "GET", "/properties?page_size=1")
    if existing and existing.get("total", 0) > 0:
        print("Demo organisation already has properties; skipping core data.")
        seed_ops(api)
        return 1 if failures else 0

    api.call("admin", "POST", "/maintenance/seed-defaults", label="maintenance defaults")
    api.call("admin", "POST", "/complaints/seed-defaults", label="complaint defaults")

    # ---- properties and rooms -------------------------------------------------
    props = {}
    for key, name, addr, postcode in [
        ("elm", "Elm Road House", "14 Elm Road", "M1 4AA"),
        ("canal", "Canal Street Block A", "2 Canal Street", "M4 5BB"),
        ("mill", "Millgate Court", "8 Millgate", "M2 6CC"),
        ("park", "Park View annexe", "Park View Road", "M3 7DD"),
    ]:
        p = api.call(
            "admin",
            "POST",
            "/properties",
            {"name": name, "address_line1": addr, "city": "Manchester", "region": "Greater Manchester", "postcode": postcode, "country_code": "GB", "landlord_user_id": api.ids["landlord"]},
            label=f"property {name}",
        )
        if p:
            props[key] = p["id"]
    print(f"Properties: {len(props)}")

    rooms: dict[str, str] = {}
    for prop, label, floor in [
        ("elm", "Room 3", "Ground"), ("elm", "Room 8", "Ground"), ("elm", "Room 14", "First"),
        ("elm", "Room 15", "First"), ("elm", "Room 22", "Second"), ("elm", "Room 27", "Second"),
        ("canal", "Room 8", "Ground"), ("canal", "Room 21", "First"),
        ("mill", "Room 31", "Second"), ("park", "Room 102", "First"),
    ]:
        if prop not in props:
            continue
        r = api.call("admin", "POST", "/rooms", {"property_id": props[prop], "label": label, "floor_label": floor, "max_occupancy": 1}, label=f"room {prop} {label}")
        if r:
            rooms[f"{prop}:{label}"] = r["id"]
    print(f"Rooms: {len(rooms)}")

    # ---- tenants --------------------------------------------------------------
    tenants: dict[str, str] = {}

    # Demo login auto-creates a "Demo Tenant" record linked to the tenant demo user.
    # Turn it into Ali Hassan (the main demo persona) and retire any duplicate rows.
    linked = [t for t in (api.call("admin", "GET", "/tenants?page_size=100") or {}).get("items", []) if t.get("user_id") == api.ids["tenant"]]
    ali_patch = {
        "preferred_name": "Ali",
        "full_name": "Ali Hassan",
        "email": "ali.h@example.com",
        "phone": "07700 900 412",
        "tenancy_reference": "TEN-2204",
        "consent_given_at": datetime.now(timezone.utc).isoformat(),
        "consent_notes": "Data sharing consent given at move-in.",
        "needs_goals": "Employment support, independent living skills, ground floor room",
        "assigned_property_id": props.get("elm"),
        "assigned_room_id": rooms.get("elm:Room 14"),
    }
    if linked:
        res = api.call("admin", "PATCH", f"/tenants/{linked[0]['id']}", ali_patch, label="tenant ali")
        if res:
            tenants["ali"] = linked[0]["id"]
        for dup in linked[1:]:
            if api.call("admin", "DELETE", f"/tenants/{dup['id']}", label="remove duplicate demo tenant") is None:
                api.call("admin", "PATCH", f"/tenants/{dup['id']}", {"full_name": "Duplicate demo record", "status": "inactive", "user_id": None}, label="retire duplicate")

    def where(prop: str, room: str) -> dict[str, str]:
        out: dict[str, str] = {}
        if prop in props:
            out["assigned_property_id"] = props[prop]
        if f"{prop}:{room}" in rooms:
            out["assigned_room_id"] = rooms[f"{prop}:{room}"]
        return out

    for key, name, email, phone, extra in [
        ("grace", "Grace Mensah", "grace.m@example.com", "07700 900 233", where("canal", "Room 8")),
        ("daniel", "Daniel Price", "daniel.p@example.com", "07700 900 318", where("mill", "Room 31")),
        ("sana", "Sana Iqbal", "sana.i@example.com", "07700 900 507", where("park", "Room 102")),
        ("liam", "Liam Walker", "liam.w@example.com", "07700 900 144", where("elm", "Room 3")),
        ("fatima", "Fatima Ahmed", "fatima.a@example.com", "07700 900 622", where("canal", "Room 21")),
    ]:
        t = api.call(
            "admin",
            "POST",
            "/tenants",
            {
                "preferred_name": name.split()[0],
                "full_name": name,
                "email": email,
                "phone": phone,
                "tenancy_reference": f"TEN-{abs(hash(name)) % 9000 + 1000}",
                "consent_given_at": datetime.now(timezone.utc).isoformat(),
                "consent_notes": "Data sharing consent given at move-in.",
                "needs_goals": "Employment support, independent living skills" if key == "ali" else None,
                **extra,
            },
            label=f"tenant {name}",
        )
        if t:
            tenants[key] = t["id"]
            if extra:  # room placement is only accepted on update
                api.call("admin", "PATCH", f"/tenants/{t['id']}", extra, label=f"place {name}")
    print(f"Tenants: {len(tenants)}")

    # ---- caseloads and daily logs ---------------------------------------------
    for key in ("ali", "daniel", "liam", "fatima"):
        if key in tenants:
            api.call("admin", "POST", "/case-assignments", {"tenant_id": tenants[key], "support_worker_user_id": api.ids["worker"], "assignment_notes": "Primary support worker"}, label=f"assign {key}")
    if "ali" in tenants:
        api.call(
            "worker",
            "POST",
            "/daily-logs",
            {
                "tenant_id": tenants["ali"],
                "activity_category": "keywork",
                "summary": "Employment goals and a leak under the sink",
                "notes": "Ali wants warehouse work and has no CV yet. Reported a water leak under the kitchen sink this morning. Follow up on forklift funding form.",
                "interaction_type": "in_person",
                "follow_up_required": True,
                "next_action": "Build CV, raise repair, book forklift course",
            },
            label="daily log ali",
        )
    if "liam" in tenants:
        api.call("worker", "POST", "/daily-logs", {"tenant_id": tenants["liam"], "activity_category": "welfare_check", "summary": "Weekly check-in", "notes": "Settled in well. Plan on track.", "interaction_type": "in_person", "follow_up_required": False}, label="daily log liam")

    # ---- repairs ---------------------------------------------------------------
    def repair(title: str, desc: str, prio: str, prop: str, room: str | None, tenant: str | None, who: str = "admin") -> dict | None:
        body: dict[str, Any] = {"title": title, "description": desc, "priority": prio, "property_id": props[prop], "requires_approval": False}
        if room and f"{prop}:{room}" in rooms:
            body["room_id"] = rooms[f"{prop}:{room}"]
        if tenant and tenant in tenants:
            body["tenant_id"] = tenants[tenant]
        return api.call(who, "POST", "/maintenance", body, label=f"repair {title}")

    if "elm" in props:
        leak = repair("Water leak under sink", "Water leaking under the kitchen sink in Room 14, started this morning.", "urgent", "elm", "Room 14", "ali")
        if leak:
            api.call("admin", "POST", f"/maintenance/{leak['id']}/assign", {"assigned_user_id": api.ids["contractor"], "note": "SafeHome Plumbing, today 12:00 to 16:00"}, label="assign leak")
        tap = repair("Kitchen tap replaced", "Replace dripping kitchen tap.", "normal", "elm", None, None)
        if tap:
            api.call("admin", "POST", f"/maintenance/{tap['id']}/assign", {"assigned_user_id": api.ids["contractor"]}, label="assign tap")
        repair("Loose cupboard door", "Cupboard door in Room 14 is loose.", "normal", "elm", "Room 14", "ali")
        repair("Replace smoke alarm", "Smoke alarm in Room 3 needs replacing.", "high", "elm", "Room 3", "liam")
    if "canal" in props:
        repair("Broken window lock", "Window lock broken in Room 8.", "high", "canal", "Room 8", "grace")
    if "mill" in props:
        h = repair("Heating not working", "No heating in Room 31.", "high", "mill", "Room 31", "daniel")
        if h:
            api.call("admin", "POST", f"/maintenance/{h['id']}/assign", {"assigned_user_id": api.ids["contractor"], "note": "Northern Heat"}, label="assign heating")
    if "park" in props:
        d = repair("Damp in bathroom", "Damp patch in Room 102 bathroom.", "normal", "park", "Room 102", "sana")
        if d:
            api.call("admin", "POST", f"/maintenance/{d['id']}/assign", {"assigned_user_id": api.ids["contractor"]}, label="assign damp")

    # ---- complaints ------------------------------------------------------------
    api.call("admin", "POST", "/complaints", {"title": "Noise complaint, Floor 2", "description": "Repeated late-night noise on Floor 2.", "priority": "high", "property_id": props.get("elm"), "tenant_id": tenants.get("liam")}, label="complaint noise")

    # ---- housing applications --------------------------------------------------
    for key, reqs, prio in [
        ("ali", "New placement: ground floor room at Elm Road, employment support.", "normal"),
        ("grace", "Room transfer to a quieter room.", "normal"),
        ("daniel", "New placement near Millgate.", "normal"),
        ("sana", "Tenancy extension.", "high"),
    ]:
        if key in tenants:
            api.call("admin", "POST", "/housing-applications", {"tenant_id": tenants[key], "housing_requirements": reqs, "priority": prio, "submit": True}, label=f"application {key}")

    # ---- support plan ----------------------------------------------------------
    if "ali" in tenants:
        plan = api.call(
            "worker",
            "POST",
            f"/tenants/{tenants['ali']}/support-plans",
            {
                "tenant_id": tenants["ali"],
                "title": "Ali's support plan",
                "description": "Employment, independent living and wellbeing goals.",
                "support_objectives": "Find a warehouse job; complete forklift training; learn to budget weekly.",
                "responsible_worker_user_id": api.ids["worker"],
                "start_date": date.today().isoformat(),
                "planned_review_date": (date.today() + timedelta(days=14)).isoformat(),
                "tenant_summary": "Your goals: a warehouse job, forklift training and weekly budgeting.",
                "contributor_user_ids": [],
            },
            label="support plan ali",
        )
        if plan:
            api.call("worker", "POST", f"/tenants/{tenants['ali']}/support-plans/{plan['id']}/activate", label="activate plan")

    # ---- community services ----------------------------------------------------
    for cat, name, hrs, elig in [
        ("food_bank", "Riverside Food Bank", "Mon, Wed, Fri 10:00 to 14:00", "Referral needed"),
        ("kitchen", "Community Kitchen at St Anne's", "Daily 12:00 to 14:00", "Open to all"),
        ("clothing_bank", "Clothes Closet", "Tue and Thu 11:00 to 15:00", "Open to all"),
        ("local_service", "Citizens Advice drop-in", "Mon 09:30 to 12:30", "Open to all"),
    ]:
        api.call("admin", "POST", "/community-services", {"category": cat, "name": name, "opening_hours": hrs, "eligibility": elig, "address_line": "Manchester M1", "information_source": "Verified by housing team", "is_published": True}, label=f"service {name}")

    # ---- announcement ----------------------------------------------------------
    api.call("admin", "POST", "/communications/announcements", {"title": "Water shut-off on Friday, 9:00 to 12:00", "body": "The water supply to Elm Road House will be off on Friday between 9:00 and 12:00 while the leak on the ground floor is fixed. Please store water if you need it.", "priority": "normal", "audience": "tenants_only", "channels": {"in_app": True, "push": True, "sms": True, "email": False}, "require_translation_review": False}, label="announcement")

    seed_ops(api)

    print()
    if failures:
        print(f"{len(failures)} call(s) failed:")
        for f in failures:
            print(" -", f)
        return 1
    print("Demo data seeded.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

