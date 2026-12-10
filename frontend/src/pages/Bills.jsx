import { useEffect, useState } from "react";
import { LuTrash2, LuUpload } from "react-icons/lu";

import { deleteBill, listBills, readBill, saveBill } from "../services/api";
import { shrinkImage } from "../lib/image";

const FIELDS = [
  { key: "month", label: "Month", type: "text" },
  { key: "units", label: "Units (kWh)", type: "number" },
  { key: "amount", label: "Amount (₹)", type: "number" },
  { key: "due_date", label: "Due date", type: "text" },
];

// The AI's reply is untrusted: keep only the types the form expects.
function clean(result) {
  const text = (v) => (typeof v === "string" ? v.slice(0, 40) : "");
  const number = (v) => (Number.isFinite(v) && v >= 0 ? String(v) : "");
  return {
    month: text(result?.month),
    units: number(result?.units),
    amount: number(result?.amount),
    due_date: text(result?.due_date),
  };
}

function BillCard({ bill, onSave, onDelete }) {
  const [form, setForm] = useState(bill);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirty = FIELDS.some((f) => form[f.key] !== bill[f.key]);

  return (
    <li className="bill">
      <button
        type="button"
        className={`bill-photo ${open ? "open" : ""}`}
        onClick={() => setOpen(!open)}
        aria-label={open ? "Shrink bill photo" : "Enlarge bill photo"}
      >
        <img src={bill.image} alt={`Electricity bill ${bill.month || bill.name}`} />
      </button>

      <form
        className="bill-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(form);
        }}
      >
        <strong className="bill-name">{bill.name}</strong>
        <div className="bill-fields">
          {FIELDS.map((f) => (
            <label key={f.key} className="field">
              <span className="caption">{f.label}</span>
              <input
                className="input"
                type={f.type}
                step="any"
                min={f.type === "number" ? 0 : undefined}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="bill-actions">
          <button type="submit" className="btn small" disabled={!dirty}>
            Save changes
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => (confirming ? onDelete(bill.id) : setConfirming(true))}
            onBlur={() => setConfirming(false)}
          >
            <LuTrash2 aria-hidden="true" /> {confirming ? "Click again to delete" : "Delete"}
          </button>
        </div>
      </form>
    </li>
  );
}

function Bills() {
  const [bills, setBills] = useState([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listBills()
      .then(setBills)
      .catch(() => setError("Couldn't load your saved bills."));
  }, []);

  function replace(bill) {
    setBills((prev) =>
      prev.some((b) => b.id === bill.id)
        ? prev.map((b) => (b.id === bill.id ? bill : b))
        : [bill, ...prev]
    );
  }

  async function upload(file) {
    if (!file || busy) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG or WebP photo. For a PDF bill, take a screenshot of it.");
      return;
    }

    setBusy(true);
    let bill;
    let kept;
    try {
      setStatus("Saving your bill…");
      const image = await shrinkImage(file);
      bill = {
        id: String(Date.now()),
        name: file.name.slice(0, 80),
        image,
        month: "",
        units: "",
        amount: "",
        due_date: "",
      };
      // Save first, so the photo is kept even if the AI can't read it.
      ({ kept } = await saveBill(bill));
      replace(bill);
    } catch (e) {
      setError(e?.message || "Couldn't save this bill.");
      setStatus("");
      setBusy(false);
      return;
    }

    const saved = kept ? "Bill saved." : "Bill kept for this visit only: storage isn't available here.";
    try {
      setStatus("Reading the bill with AI…");
      const result = await readBill(bill.image);
      if (result?.is_bill === false) {
        setStatus(`${saved} It doesn't look like an electricity bill.`);
      } else {
        bill = { ...bill, ...clean(result) };
        await saveBill(bill);
        replace(bill);
        setStatus(`${saved} Check the numbers below against your bill.`);
      }
    } catch {
      setStatus(`${saved} The AI couldn't read it, so type the details in below.`);
    }
    setBusy(false);
  }

  async function save(bill) {
    try {
      setError("");
      await saveBill(bill);
      replace(bill);
      setStatus("Changes saved.");
    } catch (e) {
      setError(e?.message || "Couldn't save the changes.");
    }
  }

  async function remove(id) {
    try {
      setError("");
      await deleteBill(id);
      setBills((prev) => prev.filter((b) => b.id !== id));
      setStatus("Bill deleted.");
    } catch {
      setError("Couldn't delete that bill.");
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Bills</h1>
          <p>Upload an electricity bill. EcoMind reads it and keeps it here.</p>
        </div>
      </div>

      <label
        className={`dropzone ${busy ? "busy" : ""}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files[0]);
        }}
      >
        <LuUpload aria-hidden="true" />
        <strong>{busy ? "Working…" : "Upload your bill"}</strong>
        <span className="caption">Click to choose a photo, or drop it here (JPG, PNG, WebP)</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            upload(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>

      <p className="caption" role="status">{status}</p>
      {error && <p className="notice">{error}</p>}

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">
            Saved bills <small>{bills.length}</small>
          </h2>
        </div>
        {bills.length === 0 ? (
          <p className="caption">No bills yet.</p>
        ) : (
          <ul className="bill-list">
            {bills.map((b) => (
              <BillCard
                // remount when the saved values change, so the form refills
                key={[b.id, b.month, b.units, b.amount, b.due_date].join("|")}
                bill={b} onSave={save} onDelete={remove} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default Bills;
