import { useState, useEffect, useCallback, useRef } from "react";

const API_BASE = "https://pvrpfzhcbhoehyezuxqq.supabase.co/functions/v1/leads-api";

// ─── API helpers ────────────────────────────────────────────────────────────
async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["x-auth-token"] = token;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.message || "Request failed");
  return data;
}

// ─── Status & Source configs ────────────────────────────────────────────────
const STATUS_CONFIG = {
  New:       { bg: "#E6F1FB", text: "#0C447C", border: "#185FA5" },
  Contacted: { bg: "#FAEEDA", text: "#633806", border: "#854F0B" },
  Qualified: { bg: "#EAF3DE", text: "#27500A", border: "#3B6D11" },
  Lost:      { bg: "#FCEBEB", text: "#791F1F", border: "#A32D2D" },
};

const SOURCE_ICONS = { Website: "🌐", Instagram: "📸", Referral: "👥" };
const STATUSES = ["New", "Contacted", "Qualified", "Lost"];
const SOURCES = ["Website", "Instagram", "Referral"];

// ─── Utility ─────────────────────────────────────────────────────────────────
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

function formatDate(str) {
  return new Date(str).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function initials(name) {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

// ─── Shared Components ────────────────────────────────────────────────────────
function Badge({ status }) {
  const c = STATUS_CONFIG[status] || {};
  return (
    <span style={{
      background: c.bg, color: c.text, border: `1px solid ${c.border}`,
      borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 500, whiteSpace: "nowrap"
    }}>{status}</span>
  );
}

function Spinner() {
  return (
    <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
      <div style={{
        width: 28, height: 28, border: "3px solid #e5e7eb",
        borderTop: "3px solid #2563eb", borderRadius: "50%",
        animation: "spin 0.8s linear infinite"
      }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

function EmptyState({ message, icon = "📭" }) {
  return (
    <div style={{ textAlign: "center", padding: "60px 20px", color: "#6b7280" }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>{icon}</div>
      <p style={{ margin: 0, fontSize: 15 }}>{message}</p>
    </div>
  );
}

function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div style={{
      position: "fixed", bottom: 24, right: 24, zIndex: 9999,
      background: toast.type === "error" ? "#FEF2F2" : "#F0FDF4",
      border: `1px solid ${toast.type === "error" ? "#FCA5A5" : "#86EFAC"}`,
      color: toast.type === "error" ? "#991B1B" : "#166534",
      borderRadius: 10, padding: "12px 18px", fontSize: 14, fontWeight: 500,
      boxShadow: "0 4px 16px rgba(0,0,0,0.08)", maxWidth: 340,
      animation: "fadeInUp 0.3s ease"
    }}>
      {toast.type === "error" ? "❌ " : "✅ "}{toast.message}
      <style>{`@keyframes fadeInUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );
}

function Modal({ open, title, onClose, children }) {
  if (!open) return null;
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000, display: "flex",
      alignItems: "center", justifyContent: "center",
      background: "rgba(0,0,0,0.4)", backdropFilter: "blur(2px)"
    }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{
        background: "#fff", borderRadius: 14, padding: "28px 32px",
        width: "100%", maxWidth: 480, boxShadow: "0 20px 60px rgba(0,0,0,0.15)",
        maxHeight: "90vh", overflowY: "auto"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#111827" }}>{title}</h2>
          <button onClick={onClose} style={{
            background: "none", border: "none", cursor: "pointer",
            fontSize: 20, color: "#9CA3AF", lineHeight: 1, padding: "4px 8px"
          }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── Lead Form ────────────────────────────────────────────────────────────────
function LeadForm({ initial = {}, onSubmit, loading }) {
  const [form, setForm] = useState({
    name: initial.name || "",
    email: initial.email || "",
    status: initial.status || "New",
    source: initial.source || "Website",
    notes: initial.notes || ""
  });
  const [errors, setErrors] = useState({});

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required";
    if (!form.email.trim()) e.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Invalid email format";
    if (!form.source) e.source = "Source is required";
    return e;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    onSubmit(form);
  }

  const field = (label, name, type = "text", opts) => (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>{label}</label>
      {type === "select" ? (
        <select
          value={form[name]}
          onChange={e => { setForm(f => ({ ...f, [name]: e.target.value })); setErrors(er => ({ ...er, [name]: "" })); }}
          style={{
            width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: 14,
            border: `1.5px solid ${errors[name] ? "#EF4444" : "#D1D5DB"}`,
            background: "#fff", color: "#111827", outline: "none"
          }}
        >
          {opts.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : type === "textarea" ? (
        <textarea
          value={form[name]}
          onChange={e => setForm(f => ({ ...f, [name]: e.target.value }))}
          rows={3}
          style={{
            width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: 14,
            border: "1.5px solid #D1D5DB", background: "#fff", color: "#111827",
            outline: "none", resize: "vertical", boxSizing: "border-box"
          }}
        />
      ) : (
        <input
          type={type}
          value={form[name]}
          onChange={e => { setForm(f => ({ ...f, [name]: e.target.value })); setErrors(er => ({ ...er, [name]: "" })); }}
          style={{
            width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: 14,
            border: `1.5px solid ${errors[name] ? "#EF4444" : "#D1D5DB"}`,
            background: "#fff", color: "#111827", outline: "none", boxSizing: "border-box"
          }}
        />
      )}
      {errors[name] && <p style={{ margin: "4px 0 0", fontSize: 12, color: "#EF4444" }}>{errors[name]}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit}>
      {field("Full Name *", "name")}
      {field("Email Address *", "email", "email")}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div>{field("Status", "status", "select", STATUSES)}</div>
        <div>{field("Source *", "source", "select", SOURCES)}</div>
      </div>
      {field("Notes", "notes", "textarea")}
      <button type="submit" disabled={loading} style={{
        width: "100%", padding: "10px", background: loading ? "#93C5FD" : "#2563EB",
        color: "#fff", border: "none", borderRadius: 8, fontSize: 15,
        fontWeight: 600, cursor: loading ? "not-allowed" : "pointer", marginTop: 4
      }}>
        {loading ? "Saving..." : (initial.id ? "Update Lead" : "Create Lead")}
      </button>
    </form>
  );
}

// ─── Auth Screen ──────────────────────────────────────────────────────────────
function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "sales_user" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api(`/auth/${mode}`, { method: "POST", body: form });
      onAuth(data.data.token, data.data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const inp = (placeholder, name, type = "text") => (
    <input
      type={type}
      placeholder={placeholder}
      value={form[name]}
      onChange={e => setForm(f => ({ ...f, [name]: e.target.value }))}
      required
      style={{
        width: "100%", padding: "11px 14px", border: "1.5px solid #E5E7EB",
        borderRadius: 9, fontSize: 14, color: "#111827", background: "#FAFAFA",
        outline: "none", boxSizing: "border-box", marginBottom: 10
      }}
    />
  );

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg, #EFF6FF 0%, #F0FDF4 100%)"
    }}>
      <div style={{
        background: "#fff", borderRadius: 18, padding: "40px 36px",
        width: "100%", maxWidth: 420, boxShadow: "0 8px 40px rgba(0,0,0,0.08)"
      }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 14, background: "#2563EB",
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            fontSize: 26, marginBottom: 14
          }}>📊</div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: "#111827" }}>Smart Leads</h1>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: "#6B7280" }}>
            {mode === "login" ? "Sign in to your account" : "Create a new account"}
          </p>
        </div>

        {error && (
          <div style={{
            background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8,
            padding: "10px 14px", fontSize: 13, color: "#991B1B", marginBottom: 16
          }}>{error}</div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === "register" && inp("Full Name", "name")}
          {inp("Email address", "email", "email")}
          {inp("Password", "password", "password")}
          {mode === "register" && (
            <select
              value={form.role}
              onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
              style={{
                width: "100%", padding: "11px 14px", border: "1.5px solid #E5E7EB",
                borderRadius: 9, fontSize: 14, color: "#111827", background: "#FAFAFA",
                outline: "none", boxSizing: "border-box", marginBottom: 10
              }}
            >
              <option value="sales_user">Sales User</option>
              <option value="admin">Admin</option>
            </select>
          )}
          <button type="submit" disabled={loading} style={{
            width: "100%", padding: "12px", background: loading ? "#93C5FD" : "#2563EB",
            color: "#fff", border: "none", borderRadius: 9, fontSize: 15,
            fontWeight: 600, cursor: loading ? "not-allowed" : "pointer", marginTop: 4
          }}>
            {loading ? "Please wait..." : (mode === "login" ? "Sign In" : "Create Account")}
          </button>
        </form>

        <div style={{ marginTop: 20, textAlign: "center" }}>
          <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>
            {mode === "login" ? "No account yet? " : "Already have an account? "}
            <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}
              style={{ background: "none", border: "none", color: "#2563EB", cursor: "pointer", fontSize: 13, fontWeight: 600, padding: 0 }}>
              {mode === "login" ? "Register" : "Sign in"}
            </button>
          </p>
        </div>

        {mode === "login" && (
          <div style={{
            marginTop: 20, padding: "12px 14px", background: "#F8FAFC",
            border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 12, color: "#6B7280"
          }}>
            <strong style={{ color: "#374151" }}>Demo credentials:</strong><br />
            Email: <code>admin@smartleads.com</code><br />
            Password: <code>Admin@123</code>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ leads }) {
  const counts = STATUSES.reduce((acc, s) => ({ ...acc, [s]: leads.filter(l => l.status === s).length }), {});
  const total = leads.length;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10, marginBottom: 20 }}>
      {[["Total", total, "#6366F1", "#EEF2FF", "#4338CA"], ...STATUSES.map(s => [s, counts[s], STATUS_CONFIG[s].border, STATUS_CONFIG[s].bg, STATUS_CONFIG[s].text])].map(([label, count, border, bg, text]) => (
        <div key={label} style={{
          background: bg, border: `1.5px solid ${border}`,
          borderRadius: 10, padding: "14px 16px"
        }}>
          <p style={{ margin: 0, fontSize: 12, color: text, fontWeight: 500, opacity: 0.8 }}>{label}</p>
          <p style={{ margin: "4px 0 0", fontSize: 22, fontWeight: 700, color: text }}>{count}</p>
        </div>
      ))}
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function SmartLeadsDashboard() {
  const [token, setToken] = useState(() => localStorage.getItem("sl_token") || "");
  const [user, setUser] = useState(null);
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [editLead, setEditLead] = useState(null);
  const [viewLead, setViewLead] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [allLeads, setAllLeads] = useState([]);
  const toastTimer = useRef(null);
  const debouncedSearch = useDebounce(search, 400);

  function showToast(message, type = "success") {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  function handleAuth(tok, usr) {
    setToken(tok);
    setUser(usr);
    localStorage.setItem("sl_token", tok);
  }

  function handleLogout() {
    setToken("");
    setUser(null);
    localStorage.removeItem("sl_token");
  }

  // Verify token on mount
  useEffect(() => {
    if (!token) return;
    api("/auth/me", { token }).then(d => setUser(d.data.user)).catch(() => handleLogout());
  }, []);

  // Fetch leads
  const fetchLeads = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 10, sort });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filterStatus) params.set("status", filterStatus);
      if (filterSource) params.set("source", filterSource);
      const data = await api(`/leads?${params}`, { token });
      setLeads(data.data.leads);
      setPagination(data.data.pagination);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [token, page, debouncedSearch, filterStatus, filterSource, sort]);

  // Fetch all leads for stats
  const fetchAllLeads = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api("/leads?limit=1000", { token });
      setAllLeads(data.data.leads);
    } catch {}
  }, [token]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => { fetchAllLeads(); }, [fetchAllLeads]);
  useEffect(() => { setPage(1); }, [debouncedSearch, filterStatus, filterSource, sort]);

  async function handleCreate(form) {
    setFormLoading(true);
    try {
      await api("/leads", { method: "POST", body: form, token });
      setShowCreate(false);
      showToast("Lead created successfully!");
      fetchLeads(); fetchAllLeads();
    } catch (err) { showToast(err.message, "error"); }
    finally { setFormLoading(false); }
  }

  async function handleUpdate(form) {
    setFormLoading(true);
    try {
      await api(`/leads/${editLead.id}`, { method: "PUT", body: form, token });
      setEditLead(null);
      showToast("Lead updated successfully!");
      fetchLeads(); fetchAllLeads();
    } catch (err) { showToast(err.message, "error"); }
    finally { setFormLoading(false); }
  }

  async function handleDelete(id) {
    try {
      await api(`/leads/${id}`, { method: "DELETE", token });
      setDeleteConfirm(null);
      showToast("Lead deleted successfully!");
      fetchLeads(); fetchAllLeads();
    } catch (err) { showToast(err.message, "error"); }
  }

  function exportCSV() {
    const params = new URLSearchParams();
    if (filterStatus) params.set("status", filterStatus);
    if (filterSource) params.set("source", filterSource);
    if (debouncedSearch) params.set("search", debouncedSearch);
    const url = `${API_BASE}/leads/export/csv?${params}`;
    const a = document.createElement("a");
    const headers = { "x-auth-token": token };
    fetch(url, { headers }).then(r => r.blob()).then(blob => {
      a.href = URL.createObjectURL(blob);
      a.download = "leads.csv";
      a.click();
      showToast("CSV exported successfully!");
    }).catch(() => showToast("Export failed", "error"));
  }

  if (!token) return <AuthScreen onAuth={handleAuth} />;

  return (
    <div style={{ minHeight: "100vh", background: "#F9FAFB", fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Header */}
      <header style={{
        background: "#fff", borderBottom: "1px solid #E5E7EB",
        padding: "0 32px", display: "flex", alignItems: "center",
        justifyContent: "space-between", height: 60, position: "sticky", top: 0, zIndex: 100
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9, background: "#2563EB",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18
          }}>📊</div>
          <span style={{ fontWeight: 700, fontSize: 17, color: "#111827" }}>Smart Leads</span>
          {user?.role === "admin" && (
            <span style={{
              background: "#FEF3C7", color: "#92400E", border: "1px solid #F59E0B",
              borderRadius: 99, padding: "2px 9px", fontSize: 11, fontWeight: 600, marginLeft: 4
            }}>ADMIN</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 13, color: "#6B7280" }}>👤 {user?.name || user?.email}</span>
          <button onClick={handleLogout} style={{
            background: "none", border: "1px solid #E5E7EB", borderRadius: 7,
            padding: "6px 14px", fontSize: 13, color: "#374151", cursor: "pointer"
          }}>Sign out</button>
        </div>
      </header>

      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "28px 24px" }}>
        {/* Stats */}
        <StatsBar leads={allLeads} />

        {/* Toolbar */}
        <div style={{
          background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB",
          padding: "16px 20px", marginBottom: 16,
          display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center"
        }}>
          {/* Search */}
          <div style={{ position: "relative", flex: "1 1 220px" }}>
            <span style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", fontSize: 15, opacity: 0.4 }}>🔍</span>
            <input
              type="text"
              placeholder="Search by name or email..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: "100%", paddingLeft: 32, paddingRight: 12,
                padding: "8px 12px 8px 34px", border: "1.5px solid #E5E7EB",
                borderRadius: 8, fontSize: 14, color: "#111827", outline: "none",
                boxSizing: "border-box", background: "#F9FAFB"
              }}
            />
          </div>

          {/* Filters */}
          {[
            ["Status", filterStatus, setFilterStatus, ["", ...STATUSES]],
            ["Source", filterSource, setFilterSource, ["", ...SOURCES]],
            ["Sort", sort, setSort, ["latest", "oldest"]],
          ].map(([label, val, setter, opts]) => (
            <select key={label} value={val} onChange={e => setter(e.target.value)}
              style={{
                padding: "8px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8,
                fontSize: 14, color: "#374151", background: "#F9FAFB", outline: "none"
              }}>
              {opts.map(o => <option key={o} value={o}>{o === "" ? `All ${label}s` : o === "latest" ? "Latest first" : o === "oldest" ? "Oldest first" : o}</option>)}
            </select>
          ))}

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button onClick={exportCSV} style={{
              padding: "8px 16px", border: "1.5px solid #10B981", borderRadius: 8,
              background: "#ECFDF5", color: "#065F46", fontSize: 14, cursor: "pointer", fontWeight: 500
            }}>⬇ Export CSV</button>
            <button onClick={() => setShowCreate(true)} style={{
              padding: "8px 18px", border: "none", borderRadius: 8,
              background: "#2563EB", color: "#fff", fontSize: 14, cursor: "pointer", fontWeight: 600
            }}>＋ New Lead</button>
          </div>
        </div>

        {/* Leads Table */}
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", overflow: "hidden" }}>
          {loading ? <Spinner /> : leads.length === 0 ? (
            <EmptyState message="No leads found. Try adjusting your filters or create a new lead." icon="🔍" />
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                  {["Lead", "Email", "Status", "Source", "Created", "Actions"].map(h => (
                    <th key={h} style={{
                      padding: "12px 16px", textAlign: "left", fontSize: 12,
                      fontWeight: 600, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.04em"
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => (
                  <tr key={lead.id} style={{
                    borderBottom: i < leads.length - 1 ? "1px solid #F3F4F6" : "none",
                    transition: "background 0.15s"
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = "#F9FAFB"}
                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                  >
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: "50%",
                          background: "#EEF2FF", color: "#4338CA",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 12, fontWeight: 700, flexShrink: 0
                        }}>{initials(lead.name)}</div>
                        <span style={{ fontWeight: 500, color: "#111827", fontSize: 14 }}>{lead.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: "14px 16px", fontSize: 14, color: "#4B5563" }}>{lead.email}</td>
                    <td style={{ padding: "14px 16px" }}><Badge status={lead.status} /></td>
                    <td style={{ padding: "14px 16px", fontSize: 14, color: "#4B5563" }}>
                      {SOURCE_ICONS[lead.source]} {lead.source}
                    </td>
                    <td style={{ padding: "14px 16px", fontSize: 13, color: "#9CA3AF" }}>{formatDate(lead.created_at)}</td>
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => setViewLead(lead)} style={{
                          padding: "5px 10px", border: "1px solid #E5E7EB", borderRadius: 6,
                          background: "#F9FAFB", fontSize: 12, cursor: "pointer", color: "#374151"
                        }}>View</button>
                        <button onClick={() => setEditLead(lead)} style={{
                          padding: "5px 10px", border: "1px solid #BFDBFE", borderRadius: 6,
                          background: "#EFF6FF", fontSize: 12, cursor: "pointer", color: "#1D4ED8"
                        }}>Edit</button>
                        {user?.role === "admin" && (
                          <button onClick={() => setDeleteConfirm(lead)} style={{
                            padding: "5px 10px", border: "1px solid #FECACA", borderRadius: 6,
                            background: "#FEF2F2", fontSize: 12, cursor: "pointer", color: "#DC2626"
                          }}>Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 20 }}>
            <button disabled={!pagination.hasPrev} onClick={() => setPage(p => p - 1)}
              style={{
                padding: "7px 14px", border: "1px solid #E5E7EB", borderRadius: 7,
                background: "#fff", cursor: pagination.hasPrev ? "pointer" : "not-allowed",
                color: pagination.hasPrev ? "#374151" : "#D1D5DB", fontSize: 13
              }}>← Prev</button>
            {Array.from({ length: Math.min(pagination.totalPages, 7) }, (_, i) => {
              const p = i + 1;
              return (
                <button key={p} onClick={() => setPage(p)} style={{
                  padding: "7px 12px", border: `1px solid ${p === page ? "#2563EB" : "#E5E7EB"}`,
                  borderRadius: 7, background: p === page ? "#2563EB" : "#fff",
                  color: p === page ? "#fff" : "#374151", fontSize: 13, cursor: "pointer"
                }}>{p}</button>
              );
            })}
            <button disabled={!pagination.hasNext} onClick={() => setPage(p => p + 1)}
              style={{
                padding: "7px 14px", border: "1px solid #E5E7EB", borderRadius: 7,
                background: "#fff", cursor: pagination.hasNext ? "pointer" : "not-allowed",
                color: pagination.hasNext ? "#374151" : "#D1D5DB", fontSize: 13
              }}>Next →</button>
            <span style={{ fontSize: 13, color: "#6B7280", marginLeft: 8 }}>
              {pagination.total} total leads
            </span>
          </div>
        )}
      </main>

      {/* Modals */}
      <Modal open={showCreate} title="Create New Lead" onClose={() => setShowCreate(false)}>
        <LeadForm onSubmit={handleCreate} loading={formLoading} />
      </Modal>

      <Modal open={!!editLead} title="Edit Lead" onClose={() => setEditLead(null)}>
        {editLead && <LeadForm initial={editLead} onSubmit={handleUpdate} loading={formLoading} />}
      </Modal>

      <Modal open={!!viewLead} title="Lead Details" onClose={() => setViewLead(null)}>
        {viewLead && (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
              <div style={{
                width: 52, height: 52, borderRadius: "50%", background: "#EEF2FF",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 18, fontWeight: 700, color: "#4338CA"
              }}>{initials(viewLead.name)}</div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "#111827" }}>{viewLead.name}</h3>
                <p style={{ margin: "3px 0 0", fontSize: 14, color: "#6B7280" }}>{viewLead.email}</p>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              {[["Status", <Badge status={viewLead.status} />], ["Source", `${SOURCE_ICONS[viewLead.source]} ${viewLead.source}`],
                ["Created", formatDate(viewLead.created_at)], ["Updated", formatDate(viewLead.updated_at)]].map(([k, v]) => (
                <div key={k} style={{ background: "#F9FAFB", borderRadius: 8, padding: "10px 14px" }}>
                  <p style={{ margin: 0, fontSize: 11, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em" }}>{k}</p>
                  <div style={{ marginTop: 5, fontSize: 14, color: "#111827", fontWeight: 500 }}>{v}</div>
                </div>
              ))}
            </div>
            {viewLead.notes && (
              <div style={{ background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 8, padding: "12px 14px" }}>
                <p style={{ margin: "0 0 6px", fontSize: 12, color: "#92400E", fontWeight: 600 }}>NOTES</p>
                <p style={{ margin: 0, fontSize: 14, color: "#374151", lineHeight: 1.6 }}>{viewLead.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!deleteConfirm} title="Confirm Delete" onClose={() => setDeleteConfirm(null)}>
        {deleteConfirm && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 44, marginBottom: 14 }}>⚠️</div>
            <p style={{ fontSize: 15, color: "#374151", marginBottom: 6 }}>
              Are you sure you want to delete <strong>{deleteConfirm.name}</strong>?
            </p>
            <p style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 24 }}>This action cannot be undone.</p>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => setDeleteConfirm(null)} style={{
                flex: 1, padding: "10px", border: "1px solid #E5E7EB", borderRadius: 8,
                background: "#fff", color: "#374151", cursor: "pointer", fontSize: 14
              }}>Cancel</button>
              <button onClick={() => handleDelete(deleteConfirm.id)} style={{
                flex: 1, padding: "10px", border: "none", borderRadius: 8,
                background: "#DC2626", color: "#fff", cursor: "pointer", fontSize: 14, fontWeight: 600
              }}>Delete Lead</button>
            </div>
          </div>
        )}
      </Modal>

      <Toast toast={toast} />
    </div>
  );
}