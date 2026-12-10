import { useEffect, useRef, useState } from "react";
import { LuMic, LuSendHorizontal, LuSparkles, LuSquare } from "react-icons/lu";

import { askAI, getVoice } from "../services/api";

const QUICK_QUESTIONS = [
  "How can I reduce my electricity bill?",
  "Which appliance uses the most power?",
  "Turn off all the lights",
  "Give me energy saving tips",
  "How can I cut my carbon emissions?",
];

function AIAssistant() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text:
        "Hi! I'm EcoMind AI. Ask about your devices and energy use, or tell me to switch something on or off.",
      intro: true,
    },
  ]);
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);
  const [voice, setVoice] = useState(null);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const sendRef = useRef(null);

  // Found on load, so the click can start listening straight away.
  useEffect(() => {
    let cancelled = false;
    let found = null;
    getVoice().then((v) => {
      found = v;
      if (!cancelled) setVoice(v);
    });
    return () => {
      cancelled = true;
      // leaving the page: drop whatever was being said
      sendRef.current = null;
      found?.stop();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, loading]);

  async function sendMessage(custom) {
    const text = (custom ?? question).trim();
    if (!text || loading) return;

    // Recent turns, so follow-ups like "turn it back on" make sense.
    const history = messages
      .filter((m) => !m.intro && !m.error)
      .slice(-6)
      .map((m) => ({
        role: m.sender === "ai" ? "assistant" : "user",
        content: m.text,
      }));

    setMessages((prev) => [...prev, { sender: "user", text }]);
    setQuestion("");
    setLoading(true);

    try {
      const response = await askAI(text, history);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: response.reply, changes: response.changes },
      ]);
    } catch (error) {
      const reason =
        error?.message && error.message !== "AI request failed" && error.message !== "Failed to fetch"
          ? error.message
          : "I couldn't reach the AI service. Try again in a moment.";
      setMessages((prev) => [...prev, { sender: "ai", text: reason, error: true }]);
    }

    setLoading(false);
  }

  useEffect(() => {
    sendRef.current = sendMessage;
  });

  function toggleVoice() {
    if (listening) {
      voice.stop();
      return;
    }
    setVoiceNote("");
    setQuestion("");
    setListening(true);
    try {
      voice.start({
        onText: setQuestion,
        onEnd: (text, problem) => {
          setListening(false);
          setVoiceNote(problem);
          if (text) sendRef.current?.(text);
        },
      });
    } catch {
      setListening(false);
      setVoiceNote("Voice input couldn't start. Try again.");
    }
  }

  return (
    <div className="page ai-page">
      <div className="page-head">
        <div>
          <h1>AI Assistant</h1>
          <p>Ask about your energy use, or control your devices by chat.</p>
        </div>
      </div>

      <div className="chips">
        {QUICK_QUESTIONS.map((q) => (
          <button key={q} type="button" className="chip" onClick={() => sendMessage(q)} disabled={loading}>
            {q}
          </button>
        ))}
      </div>

      <section className="panel chat">
        <div className="chat-log" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.sender} ${m.error ? "error" : ""}`}>
              {m.sender === "ai" && (
                <span className="msg-avatar" aria-hidden="true">
                  <LuSparkles />
                </span>
              )}
              <div className="msg-bubble">
                {m.text}
                {m.changes?.length > 0 && (
                  <ul className="msg-changes">
                    {m.changes.map((c, j) => (
                      <li key={j}>
                        {c.name} switched {c.status === "ON" ? "on" : "off"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="msg ai">
              <span className="msg-avatar" aria-hidden="true">
                <LuSparkles />
              </span>
              <div className="msg-bubble typing">Thinking…</div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <input
            id="ai-question"
            className="input"
            type="text"
            placeholder={listening ? "Listening… say a command" : "Ask EcoMind AI…"}
            readOnly={listening}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          {voice && (
            <button
              type="button"
              className={`btn mic ${listening ? "on" : ""}`}
              onClick={toggleVoice}
              disabled={loading && !listening}
              aria-pressed={listening}
              aria-label={listening ? "Stop listening" : "Speak a command"}
            >
              {listening ? <LuSquare aria-hidden="true" /> : <LuMic aria-hidden="true" />}
            </button>
          )}
          <button type="submit" className="btn primary" disabled={loading || listening || !question.trim()}>
            <LuSendHorizontal aria-hidden="true" /> Send
          </button>
        </form>
        {voiceNote && <p className="notice" role="status">{voiceNote}</p>}
      </section>
    </div>
  );
}

export default AIAssistant;
