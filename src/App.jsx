import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:4000";

// idle -> searching -> chatting -> (skip/leave) -> idle, disconnected or searching 
//disconnected -> waiting on the chat screen window 

export default function App() {
  const [status, setStatus] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [strangerTyping, setStrangerTyping] = useState(false);
  const [onlineCount, setOnlineCount] = useState(null);

  const socketRef = useRef(null);
  const logEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    const socket = io(SERVER_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("online-count", (count) => setOnlineCount(count));

    socket.on("matched", () => {
      setMessages([{ from: "system", text: "Connected. Say hi." }]);
      setStrangerTyping(false);
      setStatus("chatting");
    });

    socket.on("message", (text) => {
      setMessages((prev) => [...prev, { from: "stranger", text }]);
      setStrangerTyping(false);
    });

    socket.on("typing", (isTyping) => setStrangerTyping(isTyping));

    socket.on("partner-left", () => {
      setMessages((prev) => [
        ...prev,
        { from: "system", text: "Stranger disconnected." },
      ]);
      setStrangerTyping(false);
      setStatus("disconnected");
    });

    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, strangerTyping]);

  const startSearch = () => {
    setMessages([]);
    setStatus("searching");
    socketRef.current.emit("find");
  };

  const cancelSearch = () => {
    socketRef.current.emit("leave");
    setStatus("idle");
  };

  const skip = () => {
    socketRef.current.emit("skip");
    setMessages([]);
    setStrangerTyping(false);
    setStatus("searching");
    socketRef.current.emit("find");
  };

  const stop = () => {
    socketRef.current.emit("leave");
    setStatus("idle");
  };

  const sendMessage = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || status !== "chatting") return;
    socketRef.current.emit("message", text);
    setMessages((prev) => [...prev, { from: "you", text }]);
    setDraft("");
    socketRef.current.emit("typing", false);
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    if (status !== "chatting") return;
    socketRef.current.emit("typing", true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current.emit("typing", false);
    }, 1200);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◇
          </span>
          <span className="brand-name">OpenChat</span>
        </div>
        <StatusPill status={status} onlineCount={onlineCount} />
      </header>

      <main className="stage">
        {status === "idle" && <IdlePanel onStart={startSearch} />}
        {status === "searching" && <SearchingPanel onCancel={cancelSearch} />}
        {(status === "chatting" || status==="disconnected") && (
          <ChatPanel
            messages={messages}
            strangerTyping={strangerTyping}
            draft={draft}
            onDraftChange={handleDraftChange}
            onSend={sendMessage}
            onSkip={skip}
            onStop={stop}
            logEndRef={logEndRef}
            status = {status}
          />
        )}
      </main>

      <footer className="foot-note">
        Anonymous, ephemeral, one-to-one. Nothing is saved.
      </footer>
    </div>
  );
}

function StatusPill({ status, onlineCount }) {
  const label =
    status === "idle"
      ? "offline"
      : status === "searching"
      ? "scanning"
      : "connected";

  return (
    <div className={`status-pill status-${status}`}>
      <span className="status-dot" />
      <span className="status-label">{label}</span>
      {typeof onlineCount === "number" && (
        <span className="status-count">{onlineCount} online</span>
      )}
    </div>
  );
}

function IdlePanel({ onStart }) {
  return (
    <div className="panel idle-panel">
      <h1>Talk to a stranger.</h1>
      <p className="lede">
        No account, no profile, no history. Get paired with one other person
        and start typing.
      </p>
      <button className="btn btn-primary btn-large" onClick={onStart}>
        Start chat
      </button>
    </div>
  );
}

function SearchingPanel({ onCancel }) {
  return (
    <div className="panel searching-panel">
      <div className="waveform" aria-hidden="true">
        {Array.from({ length: 9 }).map((_, i) => (
          <span key={i} style={{ animationDelay: `${i * 0.08}s` }} />
        ))}
      </div>
      <p className="scanning-text">Scanning for a stranger…</p>
      <button className="btn btn-ghost" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

function ChatPanel({
  messages,
  strangerTyping,
  draft,
  onDraftChange,
  onSend,
  onSkip,
  onStop,
  logEndRef,
  status
}) {
  return (
    <div className="panel chat-panel">
      <div className="log">
        {messages.map((m, i) => (
          <div key={i} className={`line line-${m.from}`}>
            {m.from !== "system" && (
              <span className="line-prefix">
                {m.from === "you" ? ">> you" : "<< stranger"}
              </span>
            )}
            <span className="line-text">{m.text}</span>
          </div>
        ))}
        {strangerTyping && (
          <div className="line line-stranger line-typing">
            <span className="line-prefix">&lt;&lt; stranger</span>
            <span className="typing-dots">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        <div ref={logEndRef} />
      </div>

      <form className="composer" onSubmit={onSend}>
        <input
          type="text"
          value={draft}
          onChange={onDraftChange}
          placeholder="Type a message…"
          autoFocus
          maxLength={2000}
        />
        <button type="submit" className="btn btn-primary" disabled={!draft.trim() || status === "disconnected"}>
          Send
        </button>
      </form>

      <div className="chat-actions">
        <button className="btn btn-ghost" onClick={onSkip}>
          Skip
        </button>
        <button className="btn btn-ghost btn-danger" onClick={onStop}>
          Stop
        </button>
      </div>
    </div>
  );
}
