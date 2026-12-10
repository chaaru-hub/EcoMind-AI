from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import csv
from typing import Literal
import json
import os
import shutil

from groq import APIError

from ai import advise, ask_ai, read_bill, AINotConfigured

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
SEED_DEVICES_FILE = os.path.join(DATA_DIR, "devices.json")

# Vercel's file system is read-only except /tmp, so there the device list is
# copied to /tmp and changes are saved to that copy. Changes there last only as
# long as the serverless instance, so they can reset after a while.
if os.environ.get("VERCEL"):
    DEVICES_FILE = "/tmp/devices.json"
    if not os.path.exists(DEVICES_FILE):
        shutil.copyfile(SEED_DEVICES_FILE, DEVICES_FILE)
else:
    DEVICES_FILE = SEED_DEVICES_FILE


# Every route lives under /api. On Vercel the top-level rewrite sends
# /api/... to this service with the path unchanged; locally the Vite dev
# server proxies /api to this server, so the paths are the same everywhere.
api = APIRouter(prefix="/api")


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str
    history: list[ChatTurn] = []


class BillImage(BaseModel):
    # A resized photo as a data URL; the size limit keeps requests small.
    image: str = Field(max_length=3_000_000, pattern="^data:image/jpeg;base64,")


class DeviceUpdate(BaseModel):
    status: str
    usage: int


@api.get("/")
def home():
    return {"message": "EcoMind AI Backend Running"}


@api.get("/devices")
def get_devices():
    with open(DEVICES_FILE, "r", encoding="utf-8") as f:
        devices = json.load(f)

    # A device draws its rated power when on, nothing when off.
    for d in devices:
        d["usage"] = d["rating"] if d["status"] == "ON" else 0

    return devices


@api.put("/devices/{device_id}")
def update_device(device_id: int, device: DeviceUpdate):

    with open(DEVICES_FILE, "r", encoding="utf-8") as f:
        devices = json.load(f)

    for d in devices:
        if d["id"] == device_id:
            d["status"] = device.status
            d["usage"] = device.usage
            break
    else:
        raise HTTPException(status_code=404, detail="Device not found")

    with open(DEVICES_FILE, "w", encoding="utf-8") as f:
        json.dump(devices, f, indent=2)

    return {"message": "Device updated successfully"}


@api.get("/energy")
def get_energy():
    with open(os.path.join(DATA_DIR, "energy.csv"), newline="", encoding="utf-8") as f:
        return [
            {"day": row["day"], "usage": float(row["usage"])}
            for row in csv.DictReader(f)
        ]


def set_devices(ids, status):
    """Switch several devices; returns the ones that actually changed."""
    devices = get_devices()
    changed = []

    for d in devices:
        if d["id"] in ids and d["status"] != status:
            d["status"] = status
            d["usage"] = d["rating"] if status == "ON" else 0
            changed.append({"name": d["name"], "status": status})

    if changed:
        with open(DEVICES_FILE, "w", encoding="utf-8") as f:
            json.dump(devices, f, indent=2)

    return changed


def call_ai(function, *args):
    try:
        return function(*args)
    except AINotConfigured:
        raise HTTPException(
            status_code=503,
            detail="AI isn't set up: add GROQ_API_KEY to the server's environment.",
        )
    except APIError:
        raise HTTPException(
            status_code=502,
            detail="The AI service returned an error. Check the Devices page before retrying.",
        )


@api.post("/chat")
def chat(data: ChatRequest):

    history = [turn.model_dump() for turn in data.history[-6:]]
    reply, changes = call_ai(
        ask_ai, data.question, history, get_devices(), get_energy(), set_devices
    )

    return {"reply": reply, "changes": changes}


@api.post("/insights")
def insights():
    return {"recommendation": call_ai(advise, get_devices(), get_energy())}


@api.post("/bills/read")
def read_bill_photo(data: BillImage):
    # The photo is only passed on to the AI; the server doesn't keep it.
    try:
        return call_ai(read_bill, data.image)
    except ValueError:
        raise HTTPException(status_code=502, detail="The AI couldn't read this bill.")


app.include_router(api)
