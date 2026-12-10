// The API is always reached at /api on the same site: on Vercel a rewrite
// routes it to the backend service, and in `npm run dev` Vite proxies it to
// the FastAPI server on port 8000 (see vite.config.js).
// Set VITE_API_URL to use a backend somewhere else.
const API_URL = import.meta.env.VITE_API_URL ?? "/api";

// --------------------
// Get Devices
// --------------------
export async function getDevices() {
  const response = await fetch(`${API_URL}/devices`);

  if (!response.ok) {
    throw new Error("Failed to fetch devices");
  }

  return await response.json();
}

// --------------------
// Update Device
// --------------------
export async function updateDevice(id, status, usage) {
  const response = await fetch(`${API_URL}/devices/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      status,
      usage,
    }),
  });

  if (!response.ok) {
    throw new Error("Failed to update device");
  }

  return await response.json();
}

// --------------------
// Get Energy
// --------------------
export async function getEnergy() {
  const response = await fetch(`${API_URL}/energy`);

  if (!response.ok) {
    throw new Error("Failed to fetch energy");
  }

  return await response.json();
}

// --------------------
// AI Chat
// --------------------
export async function askAI(question, history = []) {
  const response = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      question,
      history,
    }),
  });

  if (!response.ok) {
    // the backend explains what went wrong, e.g. a missing GROQ_API_KEY
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || "AI request failed");
  }

  return await response.json();
}

// --------------------
// AI Recommendation
// --------------------
export async function getAdvice() {
  const response = await fetch(`${API_URL}/insights`, { method: "POST" });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || "AI request failed");
  }

  return await response.json();
}

// --------------------
// Electricity bills
// --------------------
// Bills are saved in this browser (localStorage). The server keeps nothing.
const BILLS_KEY = "ecomind-bills";

export async function listBills() {
  try {
    return JSON.parse(localStorage.getItem(BILLS_KEY)) ?? [];
  } catch {
    return [];
  }
}

function storeBills(bills) {
  try {
    localStorage.setItem(BILLS_KEY, JSON.stringify(bills));
  } catch {
    throw new Error("This browser's storage is full. Delete an old bill first.");
  }
}

export async function saveBill(bill) {
  const others = (await listBills()).filter((b) => b.id !== bill.id);
  storeBills([bill, ...others]);
  return { kept: true };
}

export async function deleteBill(id) {
  storeBills((await listBills()).filter((b) => b.id !== id));
}

export async function readBill(image) {
  const response = await fetch(`${API_URL}/bills/read`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "AI request failed");
  }

  return await response.json();
}

// --------------------
// Voice commands
// --------------------
// Uses the browser's speech recognition (Chrome, Edge, Safari). Returns null
// where the browser has none, and the mic button is then hidden.
export async function getVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return null;
  let current = null;

  return {
    // onText: words heard so far. onEnd: the finished command, and a problem if any.
    start({ onText, onEnd }) {
      const recognition = new Recognition();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      let heard = "";
      let problem = "";

      recognition.onresult = (event) => {
        heard = Array.from(event.results, (r) => r[0].transcript).join("");
        onText(heard);
      };
      recognition.onerror = (event) => {
        problem =
          event.error === "not-allowed"
            ? "Allow microphone access in your browser to use voice commands."
            : "I couldn't hear that. Try again.";
      };
      recognition.onend = () => onEnd(heard.trim(), problem);

      current = recognition;
      recognition.start();
    },
    stop: () => current?.stop(),
  };
}
