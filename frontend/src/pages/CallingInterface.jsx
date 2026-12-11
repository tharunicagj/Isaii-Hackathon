import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { Phone, PhoneCall, PhoneIncoming, PhoneOff } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const outcomes = ["Answered", "No Answer", "Busy", "Wrong Number", "Failed"];
const leadStatuses = ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Converted", "Lost"];

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remaining = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remaining}`;
}

export default function CallingInterface() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [leads, setLeads] = useState([]);
  const [calls, setCalls] = useState([]);
  const [activeCall, setActiveCall] = useState(null);
  const [dispositionCall, setDispositionCall] = useState(null);
  const [phone, setPhone] = useState("");
  const [leadId, setLeadId] = useState("");
  const [direction, setDirection] = useState("OUTBOUND");
  const [elapsed, setElapsed] = useState(0);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [savingDisposition, setSavingDisposition] = useState(false);
  const [disposition, setDisposition] = useState({
    outcome: "Answered",
    customerResponse: "",
    interest: "Unknown",
    followUpRequired: false,
    followUpAt: "",
    leadStatus: "Contacted",
    notes: ""
  });

  const loadPageData = async () => {
    setError("");
    try {
      const params = { limit: 25 };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const [leadResponse, callResponse, pendingResponse] = await Promise.all([
        api.get("/leads", { params }),
        api.get("/calls", { params }),
        api.get("/calls/pending-dispositions")
      ]);
      setLeads(leadResponse.data.leads);
      setCalls(callResponse.data.calls);
      const pendingForUser = pendingResponse.data.calls.find((call) =>
        String(call.employeeId?._id || call.employeeId) === String(user.id)
      );
      if (pendingForUser) setDispositionCall(pendingForUser);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load calling workspace");
    }
  };

  useEffect(() => {
    api.get("/branches")
      .then(({ data }) => {
        setBranches(data.branches);
        if (!isSuperAdmin && data.branches[0]) setBranchId(String(data.branches[0]._id));
      })
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load branches"));
  }, []);

  useEffect(() => { loadPageData(); }, [branchId]);

  useEffect(() => {
    if (!activeCall?.connectedAt || activeCall.status !== "CONNECTED") return undefined;
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - new Date(activeCall.connectedAt).getTime()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall]);

  useEffect(() => {
    const token = localStorage.getItem("myconnect_token");
    if (!token) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", { auth: { token } });
    socket.on("call:disconnected", (event) => {
      if (String(event.employeeId) !== String(user.id)) return;
      setActiveCall(null);
      setDispositionCall((current) => current || { _id: event.callId });
      setToast("Call ended. Complete the required disposition to continue.");
    });
    socket.on("followup:reminder", () => setToast("A follow-up is due soon."));
    socket.on("followup:overdue", () => setToast("A follow-up is overdue."));
    return () => socket.disconnect();
  }, [user.id]);

  const selectedLead = useMemo(
    () => leads.find((lead) => lead._id === leadId),
    [leads, leadId]
  );

  const startCall = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const payload = {
        direction,
        phone: selectedLead?.phone || phone,
        ...(leadId ? { leadId } : {}),
        ...(isSuperAdmin && branchId ? { branchId } : {})
      };
      const { data } = await api.post("/calls/demo/start", payload);
      setActiveCall(data.call);
      setElapsed(0);
      setPhone(data.call.phone);
      await loadPageData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to start demo call");
    }
  };

  const answerCall = async () => {
    try {
      const { data } = await api.post(`/calls/${activeCall._id}/answer`);
      setActiveCall(data.call);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to answer call");
    }
  };

  const finishCall = async () => {
    if (!activeCall) return;
    try {
      const { data } = await api.post(`/calls/${activeCall._id}/finish`);
      setCalls((current) => [data.call, ...current.filter((call) => call._id !== data.call._id)]);
      setActiveCall(null);
      setDisposition({
        outcome: activeCall.status === "RINGING" ? "No Answer" : "Answered",
        customerResponse: "",
        interest: "Unknown",
        followUpRequired: false,
        followUpAt: "",
        leadStatus: "Contacted",
        notes: ""
      });
      setDispositionCall(data.call);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to end call");
    }
  };

  const submitDisposition = async (event) => {
    event.preventDefault();
    if (!dispositionCall?._id) return;
    setSavingDisposition(true);
    setError("");
    try {
      const payload = {
        ...disposition,
        followUpAt: disposition.followUpRequired ? new Date(disposition.followUpAt).toISOString() : null
      };
      const { data } = await api.post(`/calls/${dispositionCall._id}/disposition`, payload);
      setDispositionCall(null);
      setToast(data.followUp ? "Disposition saved and follow-up created." : "Disposition saved.");
      await loadPageData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save call disposition");
    } finally {
      setSavingDisposition(false);
    }
  };

  const pressDigit = (digit) => setPhone((current) => `${current}${digit}`.slice(0, 24));

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">DEMO TELEPHONY</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Calling Interface</h1>
            <p className="mt-2 text-slate-500">Calls are simulated. No real phone call is placed.</p>
          </div>
          {isSuperAdmin && (
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 min-w-56 rounded-lg border border-slate-200 bg-white px-3 text-sm">
              <option value="">All branches</option>
              {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
            </select>
          )}
        </div>
        {toast && <div className="mt-5 flex justify-between rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-800"><span>{toast}</span><button onClick={() => setToast("")} className="font-bold">Dismiss</button></div>}
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(350px,0.9fr)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {!activeCall ? (
              <form onSubmit={startCall}>
                <h2 className="text-lg font-bold text-slate-900">Start a demo call</h2>
                <label className="mt-5 block text-sm font-semibold text-slate-700">Call a lead
                  <select value={leadId} onChange={(event) => { setLeadId(event.target.value); setPhone(""); }} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                    <option value="">Enter a phone number manually</option>
                    {leads.map((lead) => <option key={lead._id} value={lead._id}>{lead.customerName} · {lead.phone}</option>)}
                  </select>
                </label>
                <label className="mt-4 block text-sm font-semibold text-slate-700">Direction
                  <select value={direction} onChange={(event) => setDirection(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                    <option value="OUTBOUND">Outgoing</option>
                    <option value="INBOUND">Simulated incoming</option>
                  </select>
                </label>
                <div className="mt-4">
                  <label className="text-sm font-semibold text-slate-700">Phone number</label>
                  <input value={selectedLead?.phone || phone} onChange={(event) => { setLeadId(""); setPhone(event.target.value); }} disabled={Boolean(selectedLead)} placeholder="+1 555 000 0000" className="mt-2 h-12 w-full rounded-lg border border-slate-200 px-4 text-lg tracking-wide outline-none focus:border-indigo-500 disabled:bg-slate-50" />
                </div>
                <div className="mx-auto mt-5 grid max-w-xs grid-cols-3 gap-2">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((digit) => (
                    <button key={digit} type="button" onClick={() => pressDigit(digit)} className="h-11 rounded-xl border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50">{digit}</button>
                  ))}
                </div>
                <button type="submit" className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-700">
                  {direction === "OUTBOUND" ? <PhoneCall className="h-5 w-5" /> : <PhoneIncoming className="h-5 w-5" />}
                  {direction === "OUTBOUND" ? "Start outgoing call" : "Simulate incoming call"}
                </button>
              </form>
            ) : (
              <div className="py-5 text-center">
                <div className={`mx-auto grid h-20 w-20 place-items-center rounded-full ${activeCall.status === "RINGING" ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"}`}>
                  {activeCall.status === "RINGING" ? <PhoneIncoming className="h-9 w-9 animate-pulse" /> : <Phone className="h-9 w-9" />}
                </div>
                <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-slate-400">{activeCall.direction} · DEMO</p>
                <h2 className="mt-2 text-2xl font-bold text-slate-900">{activeCall.phone}</h2>
                <p className="mt-2 text-slate-500">{activeCall.status === "RINGING" ? "Incoming call ringing" : `Connected · ${formatDuration(elapsed)}`}</p>
                <div className="mt-7 flex justify-center gap-3">
                  {activeCall.status === "RINGING" && <button onClick={answerCall} className="rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white hover:bg-emerald-700">Answer</button>}
                  <button onClick={finishCall} className="flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 font-bold text-white hover:bg-rose-700"><PhoneOff className="h-4 w-4" /> End call</button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div><h2 className="text-lg font-bold text-slate-900">Recent calls</h2><p className="mt-1 text-sm text-slate-500">Completed calls require a disposition.</p></div>
              <Phone className="h-5 w-5 text-indigo-600" />
            </div>
            <div className="mt-5 space-y-3">
              {calls.slice(0, 8).map((call) => (
                <div key={call._id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <span className={`grid h-9 w-9 place-items-center rounded-full ${call.direction === "INBOUND" ? "bg-emerald-50 text-emerald-600" : "bg-indigo-50 text-indigo-600"}`}>
                    {call.direction === "INBOUND" ? <PhoneIncoming className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{call.leadId?.customerName || call.phone}</p>
                    <p className="text-xs text-slate-500">{call.employeeId?.name || "You"} · {new Date(call.startedAt).toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-slate-600">{formatDuration(call.durationSeconds || 0)}</p>
                    {!call.dispositionSubmitted && call.status === "COMPLETED" && <span className="text-[10px] font-bold text-amber-700">DISPOSITION DUE</span>}
                  </div>
                </div>
              ))}
              {calls.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No call history yet.</p>}
            </div>
          </section>
        </div>
      </div>

      {dispositionCall && (
        <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitDisposition} className="my-8 w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Required before next call</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">Call disposition</h2>
            <p className="mt-1 text-sm text-slate-500">{dispositionCall.phone || dispositionCall.leadId?.phone} · {formatDuration(dispositionCall.durationSeconds || 0)}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">Call outcome
                <select required value={disposition.outcome} onChange={(event) => setDisposition({ ...disposition, outcome: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">{outcomes.map((item) => <option key={item}>{item}</option>)}</select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Lead status
                <select required value={disposition.leadStatus} onChange={(event) => setDisposition({ ...disposition, leadStatus: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">{leadStatuses.map((item) => <option key={item}>{item}</option>)}</select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Interest
                <select value={disposition.interest} onChange={(event) => setDisposition({ ...disposition, interest: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  <option>Unknown</option><option>Interested</option><option>Not Interested</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Customer response
                <input maxLength="500" value={disposition.customerResponse} onChange={(event) => setDisposition({ ...disposition, customerResponse: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
                <input type="checkbox" checked={disposition.followUpRequired} onChange={(event) => setDisposition({ ...disposition, followUpRequired: event.target.checked })} className="h-4 w-4 accent-indigo-600" />
                Follow-up required
              </label>
              {disposition.followUpRequired && <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Follow-up date and time
                <input required type="datetime-local" value={disposition.followUpAt} onChange={(event) => setDisposition({ ...disposition, followUpAt: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
              </label>}
              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Call notes
                <textarea maxLength="2000" rows="3" value={disposition.notes} onChange={(event) => setDisposition({ ...disposition, notes: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-200 p-3 font-normal" />
              </label>
            </div>
            <button type="submit" disabled={savingDisposition} className="mt-6 h-12 w-full rounded-xl bg-indigo-600 font-bold text-white disabled:opacity-60">{savingDisposition ? "Saving..." : "Save disposition"}</button>
          </form>
        </div>
      )}
    </main>
  );
}
