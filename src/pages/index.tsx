// src/pages/index.tsx
import { useState, useEffect } from "react";
import { Doughnut, Bar, Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler,
} from "chart.js";
import {
  collection,
  addDoc,
  getDocs,
  orderBy,
  query,
} from "firebase/firestore";
import { analyzeWithGemini, AnalysisResult } from "@/lib/gemini";
import { db } from "@/lib/firebase";

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, Filler
);

// ── Types ────────────────────────────────────────────────────────
interface HistoryItem extends AnalysisResult {
  id: string;
  feedback: string;
  timestamp: string;
}

interface Toast {
  msg: string;
  type: "success" | "info" | "warn" | "error";
}

// ── Helpers ──────────────────────────────────────────────────────
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function scoreColor(score: number): string {
  if (score >= 65) return "#00FFB2";
  if (score >= 40) return "#FFD166";
  return "#FF6B6B";
}

function scoreBadgeStyle(score: number): React.CSSProperties {
  if (score >= 65) return { background: "rgba(0,255,178,0.12)", color: "#00FFB2" };
  if (score >= 40) return { background: "rgba(255,209,102,0.12)", color: "#FFD166" };
  return { background: "rgba(255,107,107,0.12)", color: "#FF6B6B" };
}

function scoreWord(score: number): string {
  if (score >= 65) return "Positive";
  if (score >= 40) return "Mixed";
  return "Negative";
}

const toastStyles: Record<string, React.CSSProperties> = {
  success: { background: "rgba(0,255,178,0.15)", color: "#00FFB2", border: "1px solid rgba(0,255,178,0.3)" },
  info: { background: "rgba(255,255,255,0.07)", color: "#ccc", border: "1px solid rgba(255,255,255,0.07)" },
  warn: { background: "rgba(255,209,102,0.12)", color: "#FFD166", border: "1px solid rgba(255,209,102,0.3)" },
  error: { background: "rgba(255,107,107,0.12)", color: "#FF6B6B", border: "1px solid rgba(255,107,107,0.3)" },
};

// ── Component ────────────────────────────────────────────────────
export default function FeedbackDashboard() {
  const [feedback, setFeedback] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory(): Promise<void> {
    try {
      const q = query(collection(db, "analyses"), orderBy("timestamp", "desc"));
      const snapshot = await getDocs(q);
      const items: HistoryItem[] = [];
      snapshot.forEach((doc) =>
        items.push({ id: doc.id, ...(doc.data() as Omit<HistoryItem, "id">) })
      );
      setHistory(items);
    } catch (err) {
      console.error("Failed to load history:", err);
    }
  }

  async function handleAnalyze(): Promise<void> {
    if (!feedback.trim()) {
      showToast("Please paste some feedback first.", "warn");
      return;
    }
    setLoading(true);
    showToast("Sending to Gemini AI…", "info");
    try {
      const data = await analyzeWithGemini(feedback);
      await addDoc(collection(db, "analyses"), {
        feedback,
        ...data,
        timestamp: new Date().toISOString(),
      });
      setResult(data);
      await loadHistory();
      showToast("Analysis complete!", "success");
    } catch (err) {
      console.error(err);
      showToast("Something went wrong. Check your API keys.", "error");
    } finally {
      setLoading(false);
    }
  }

  function showToast(msg: string, type: Toast["type"]): void {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  // ── Chart configs ────────────────────────────────────────────
  const sentimentData = result
    ? {
        labels: ["Positive", "Neutral", "Negative"],
        datasets: [
          {
            data: [
              result.sentiment_breakdown.positive,
              result.sentiment_breakdown.neutral,
              result.sentiment_breakdown.negative,
            ],
            backgroundColor: ["#00FFB2", "#FFD166", "#FF6B6B"],
            borderWidth: 0,
            hoverOffset: 6,
          },
        ],
      }
    : null;

  const themesData = result
    ? {
        labels: result.themes,
        datasets: [
          {
            data: [85, 65, 45].slice(0, result.themes.length),
            backgroundColor: ["#00FFB2", "#FFD166", "#FF6B6B"],
            borderRadius: 6,
            borderWidth: 0,
          },
        ],
      }
    : null;

  const trendItems = [...history].reverse();
  const trendData =
    trendItems.length >= 2
      ? {
          labels: trendItems.map((i) => formatDate(i.timestamp)),
          datasets: [
            {
              label: "Sentiment Score",
              data: trendItems.map((i) => i.score),
              borderColor: "#00FFB2",
              backgroundColor: "rgba(0,255,178,0.08)",
              borderWidth: 2,
              pointBackgroundColor: "#00FFB2",
              pointRadius: 4,
              tension: 0.4,
              fill: true,
            },
          ],
        }
      : null;

  const sharedChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: "rgba(255,255,255,0.05)" }, ticks: { color: "#888" } },
      y: { grid: { color: "rgba(255,255,255,0.05)" }, ticks: { color: "#888" } },
    },
  };

  // ── Render ───────────────────────────────────────────────────
  return (
    <div style={s.body}>
      {/* Header */}
      <header style={s.header}>
        <div style={s.logoDot} />
        <h1 style={s.headerTitle}>Feedback Intelligence</h1>
        <span style={s.headerSub}>Powered by Gemini AI + Firebase</span>
      </header>

      <div style={s.layout}>
        {/* ── Left Panel ── */}
        <aside style={s.leftPanel}>
          <div>
            <p style={s.panelLabel}>Customer Feedback Input</p>
            <textarea
              style={s.textarea}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder={`Paste customer feedback here. Each line is a separate entry.\n\nExample:\nThe delivery took 2 weeks, very disappointed.\nGreat product quality but pricing feels high.\nCustomer support was helpful and responsive.`}
            />
          </div>

          <button
            style={{ ...s.btn, ...(loading ? s.btnDisabled : {}) }}
            onClick={handleAnalyze}
            disabled={loading}
          >
            {loading ? "Analyzing…" : "Analyze Feedback"}
          </button>

          <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <p style={s.panelLabel}>Past Analyses</p>
            <div style={s.historyScroll}>
              {history.length === 0 ? (
                <p style={s.emptyMsg}>No history yet.</p>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    style={s.historyCard}
                    onClick={() => setResult(item)}
                  >
                    <div style={s.historyTop}>
                      <span style={{ ...s.scoreBadge, ...scoreBadgeStyle(item.score) }}>
                        {item.score}/100
                      </span>
                      <span style={s.historyDate}>{formatDate(item.timestamp)}</span>
                    </div>
                    <p style={s.historyFeedback}>
                      {item.feedback.substring(0, 80)}
                      {item.feedback.length > 80 ? "…" : ""}
                    </p>
                    <div style={s.tagRow}>
                      {item.themes.map((t) => (
                        <span key={t} style={s.tag}>{t}</span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* ── Right Panel ── */}
        <main style={s.rightPanel}>
          {!result ? (
            <div style={s.emptyState}>
              <div style={s.emptyIcon}>◎</div>
              <p style={{ fontFamily: "monospace", fontSize: 13, color: "#666" }}>
                Paste feedback and click Analyze to generate insights.
              </p>
            </div>
          ) : (
            <div style={s.grid}>
              {/* Sentiment Donut */}
              <div style={s.card}>
                <p style={s.cardTitle}>Sentiment Breakdown</p>
                <div style={{ height: 220 }}>
                  {sentimentData && (
                    <Doughnut
                      data={sentimentData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: "72%",
                        plugins: {
                          legend: {
                            position: "bottom",
                            labels: { color: "#aaa", font: { size: 11 }, padding: 16 },
                          },
                        },
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Themes Bar */}
              <div style={s.card}>
                <p style={s.cardTitle}>Top Themes</p>
                <div style={{ height: 160 }}>
                  {themesData && (
                    <Bar
                      data={themesData}
                      options={{
                        ...sharedChartOptions,
                        indexAxis: "y" as const,
                        plugins: { legend: { display: false } },
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Score Gauge */}
              <div style={s.card}>
                <p style={s.cardTitle}>Overall Sentiment Score</p>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                  <span style={s.scoreValue}>{result.score}</span>
                  <span style={{ ...s.scoreBadge, ...scoreBadgeStyle(result.score) }}>
                    {scoreWord(result.score)}
                  </span>
                </div>
                <div style={s.gaugeTrack}>
                  <div
                    style={{
                      ...s.gaugeFill,
                      width: `${result.score}%`,
                      background: scoreColor(result.score),
                    }}
                  />
                </div>
              </div>

              {/* Trend Chart */}
              <div style={s.card}>
                <p style={s.cardTitle}>Sentiment Trend Over Time</p>
                <div style={{ height: 160 }}>
                  {trendData ? (
                    <Line
                      data={trendData}
                      options={{ ...sharedChartOptions, plugins: { legend: { display: false } } }}
                    />
                  ) : (
                    <p style={s.emptyMsg}>Run at least 2 analyses to see a trend.</p>
                  )}
                </div>
              </div>

              {/* Recommendation */}
              <div style={{ ...s.card, gridColumn: "1 / -1" }}>
                <p style={s.cardTitle}>AI Marketing Recommendation</p>
                <p style={s.recommendation}>{result.recommendation}</p>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div style={{ ...s.toast, ...toastStyles[toast.type] }}>{toast.msg}</div>
      )}
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────
const s: Record<string, React.CSSProperties> = {
  body: { background: "#0A0A0F", color: "#E8E8F0", fontFamily: "'Syne', sans-serif", minHeight: "100vh" },
  header: {
    borderBottom: "1px solid rgba(255,255,255,0.07)",
    padding: "20px 40px",
    display: "flex",
    alignItems: "center",
    gap: 14,
    background: "#13131A",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  logoDot: { width: 10, height: 10, borderRadius: "50%", background: "#00FFB2", boxShadow: "0 0 12px #00FFB2" },
  headerTitle: { fontSize: 16, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" },
  headerSub: { fontFamily: "monospace", fontSize: 11, color: "#666680", marginLeft: "auto" },
  layout: { display: "grid", gridTemplateColumns: "380px 1fr", minHeight: "calc(100vh - 61px)" },
  leftPanel: {
    borderRight: "1px solid rgba(255,255,255,0.07)",
    padding: "32px 28px",
    display: "flex",
    flexDirection: "column",
    gap: 24,
    background: "#13131A",
  },
  panelLabel: {
    fontFamily: "monospace", fontSize: 10,
    letterSpacing: "0.15em", textTransform: "uppercase",
    color: "#666680", marginBottom: 10,
  },
  textarea: {
    width: "100%", height: 220,
    background: "#0A0A0F",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 10,
    color: "#E8E8F0",
    fontFamily: "monospace", fontSize: 13, lineHeight: 1.7,
    padding: 16, resize: "vertical", outline: "none",
  },
  btn: {
    width: "100%", padding: 14,
    background: "#00FFB2", color: "#0A0A0F",
    border: "none", borderRadius: 10,
    fontFamily: "'Syne', sans-serif", fontSize: 14,
    fontWeight: 700, letterSpacing: "0.06em", cursor: "pointer",
  },
  btnDisabled: { opacity: 0.5, cursor: "not-allowed" },
  historyScroll: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 },
  historyCard: {
    background: "#1C1C26",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 10, padding: 14, cursor: "pointer",
  },
  historyTop: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  historyDate: { fontFamily: "monospace", fontSize: 10, color: "#666680" },
  historyFeedback: { fontSize: 12, color: "#999", lineHeight: 1.5, marginBottom: 8 },
  tagRow: { display: "flex", flexWrap: "wrap", gap: 5 },
  tag: {
    fontFamily: "monospace", fontSize: 10,
    background: "rgba(255,255,255,0.07)", color: "#666680",
    padding: "2px 8px", borderRadius: 20,
  },
  scoreBadge: { fontFamily: "monospace", fontSize: 11, padding: "3px 8px", borderRadius: 20 },
  emptyMsg: { fontFamily: "monospace", fontSize: 12, color: "#666680", textAlign: "center", padding: "20px 0" },
  rightPanel: { padding: "32px 36px", overflowY: "auto" },
  emptyState: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12 },
  emptyIcon: { fontSize: 48, opacity: 0.3 },
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 },
  card: { background: "#13131A", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: 24 },
  cardTitle: {
    fontFamily: "monospace", fontSize: 10,
    letterSpacing: "0.15em", textTransform: "uppercase",
    color: "#666680", marginBottom: 18,
  },
  scoreValue: { fontSize: 52, fontWeight: 800, lineHeight: 1 },
  gaugeTrack: { width: "100%", height: 10, background: "#1C1C26", borderRadius: 10, overflow: "hidden", marginTop: 12 },
  gaugeFill: { height: "100%", borderRadius: 10, transition: "width 1s ease" },
  recommendation: { fontSize: 15, lineHeight: 1.7, color: "#E8E8F0", borderLeft: "3px solid #00FFB2", paddingLeft: 16 },
  toast: { position: "fixed", bottom: 28, right: 28, padding: "12px 20px", borderRadius: 10, fontFamily: "monospace", fontSize: 13, zIndex: 999 },
};