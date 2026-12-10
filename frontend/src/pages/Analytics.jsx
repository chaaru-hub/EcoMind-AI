import { useState } from "react";
import { LuSparkles } from "react-icons/lu";

import EnergyChart from "../components/EnergyChart";
import { useEnergy } from "../hooks/useEnergy";
import { useDevices } from "../hooks/useDevices";
import { getAdvice } from "../services/api";
import StatCard from "../components/StatCard";

function Analytics() {
  const energy = useEnergy();
  const peak = energy.reduce((a, b) => (b.usage > a.usage ? b : a), energy[0]);

  const { online } = useDevices();
  const top = Math.max(0, ...online.map((d) => d.usage));
  const biggest = online.filter((d) => d.usage === top);

  const [advice, setAdvice] = useState("");
  const [loading, setLoading] = useState(false);

  async function askForAdvice() {
    setLoading(true);
    try {
      setAdvice((await getAdvice()).recommendation);
    } catch {
      setAdvice("Couldn't get advice from the AI. Try again in a moment.");
    }
    setLoading(false);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Analytics</h1>
          <p>How much you use, what it costs and where it goes.</p>
        </div>
      </div>

      <div className="stat-row">
        <StatCard
          title="This month"
          value={86}
          unit="kWh"
          delta={{ text: "+5%", tone: "bad" }}
          note="vs. last month"
        />
        <StatCard
          title="Monthly bill"
          value={2840}
          prefix="₹"
          delta={{ text: "−₹220", tone: "good" }}
          note="vs. last month"
        />
        <StatCard
          title="Average per day"
          value={2.7}
          decimals={1}
          unit="kWh"
          delta={{ text: "+2%", tone: "bad" }}
          note="vs. last month"
        />
        <StatCard
          title="CO₂ reduced"
          value={18}
          unit="kg"
          delta={{ text: "+12%", tone: "good" }}
          note="vs. last month"
        />
      </div>

      <div className="analytics-grid">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">
              Daily usage <small>kWh, this week</small>
            </h2>
          </div>
          <EnergyChart data={energy} height={320} />
        </section>

        <section className="panel insights">
          <div className="panel-head">
            <h2 className="panel-title">
              <LuSparkles aria-hidden="true" className="title-icon" /> AI insights
            </h2>
          </div>

          <div className="insight">
            <span className="caption">Peak day</span>
            <strong>
              {peak.day} · <span className="num">{peak.usage} kWh</span>
            </strong>
          </div>
          <div className="insight">
            <span className="caption">Biggest consumer</span>
            <strong>
              {biggest.length === 0
                ? "Nothing is on"
                : biggest.length === 1
                  ? `${biggest[0].name} · ${top} W`
                  : `${biggest.length} devices tied at ${top} W`}
            </strong>
          </div>
          <div className="insight highlight">
            <span className="caption">Recommendation</span>
            <p aria-live="polite">
              {advice || "Get a tip based on your devices and this week's usage."}
            </p>
            <button type="button" className="btn small" onClick={askForAdvice} disabled={loading}>
              {loading ? "Thinking…" : advice ? "Another tip" : "Get AI advice"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Analytics;
