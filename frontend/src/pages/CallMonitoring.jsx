import { useEffect, useState } from "react";
import { PhoneIncoming, PhoneOutgoing, Radio } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function CallMonitoring() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [calls, setCalls] = useState([]);
  const [error, setError] = useState("");

  const loadCalls = async () => {
    setError("");
    try {
      const params = { limit: 100 };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const { data } = await api.get("/calls", { params });
      setCalls(data.calls);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load call activity");
    }
  };

  useEffect(() => {
    api.get("/branches").then(({ data }) => setBranches(data.branches)).catch((requestError) => setError(requestError.response?.data?.message || "Unable to load branches"));
  }, []);
  useEffect(() => { loadCalls(); }, [branchId]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm font-bold text-indigo-600">Telephony Operations</p><h1 className="mt-1 text-3xl font-bold text-slate-900">Call Monitoring</h1><p className="mt-2 text-slate-500">Activity from demo calls and configured telephony integrations.</p></div>
          <div className="flex items-center gap-3">
            {isSuperAdmin && <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">All branches</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}</select>}
            <button onClick={loadCalls} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700"><Radio className="h-4 w-4 text-emerald-600" /> Refresh</button>
          </div>
        </div>
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Call</th><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Branch</th><th className="px-4 py-3">Start</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Status / outcome</th><th className="px-4 py-3">Mode</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {calls.map((call) => (
                  <tr key={call._id}>
                    <td className="px-4 py-4"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-full ${call.direction === "INBOUND" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}>{call.direction === "INBOUND" ? <PhoneIncoming className="h-4 w-4" /> : <PhoneOutgoing className="h-4 w-4" />}</span><div><p className="font-semibold text-slate-800">{call.leadId?.customerName || call.phone}</p><p className="text-xs text-slate-500">{call.direction} · {call.phone}</p></div></div></td>
                    <td className="px-4 py-4 text-slate-700">{call.employeeId?.name || "—"}</td>
                    <td className="px-4 py-4 text-slate-600">{call.branchId?.name || "—"}</td>
                    <td className="px-4 py-4 text-slate-600">{new Date(call.startedAt).toLocaleString()}</td>
                    <td className="px-4 py-4 text-slate-600">{call.durationSeconds || 0}s</td>
                    <td className="px-4 py-4"><p className="font-semibold text-slate-700">{call.status}</p><p className="mt-1 text-xs text-slate-500">{call.disposition?.outcome || (call.status === "COMPLETED" ? "Disposition pending" : "—")}</p></td>
                    <td className="px-4 py-4"><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">{call.provider === "DEMO" ? "DEMO" : call.provider}</span></td>
                  </tr>
                ))}
                {!calls.length && <tr><td colSpan="7" className="py-12 text-center text-slate-500">No calls to monitor.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
