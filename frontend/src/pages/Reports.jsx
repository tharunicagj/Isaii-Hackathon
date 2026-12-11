import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Phone, Users, UserRoundCheck, CalendarCheck } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const colors = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#f43f5e", "#8b5cf6", "#64748b"];
const periods = [["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"]];

export default function Reports() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [period, setPeriod] = useState("30d");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/branches")
      .then(({ data }) => setBranches(data.branches))
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load branches"));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = { period };
    if (isSuperAdmin && branchId) params.branchId = branchId;
    api.get("/reports/summary", { params })
      .then(({ data }) => { if (active) setReport(data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Unable to load reports"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [branchId, period]);

  const exportCalls = async () => {
    try {
      const params = { period };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const response = await api.get("/reports/calls.csv", { params, responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "my-connect-call-report.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to export report");
    }
  };

  const calls = report?.calls || {};
  const followUps = report?.followUps || {};
  const stats = [
    { label: "Total calls", value: calls.total || 0, icon: Phone, tone: "bg-indigo-50 text-indigo-600" },
    { label: "Answered", value: calls.answered || 0, icon: UserRoundCheck, tone: "bg-emerald-50 text-emerald-600" },
    { label: "Converted leads", value: report?.leadStatuses?.find((item) => item._id === "Converted")?.count || 0, icon: Users, tone: "bg-violet-50 text-violet-600" },
    { label: "Follow-ups completed", value: followUps.completed || 0, icon: CalendarCheck, tone: "bg-amber-50 text-amber-600" }
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">Performance Analytics</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Reports</h1>
            <p className="mt-2 text-slate-500">Metrics are calculated from stored calls, leads, and follow-ups.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isSuperAdmin && <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">All branches</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}</select>}
            <select value={period} onChange={(event) => setPeriod(event.target.value)} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm">{periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <button onClick={exportCalls} className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" /> Export calls</button>
          </div>
        </div>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {loading && <div className="mt-5 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-700">Loading current report data...</div>}

        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return <article key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className={`grid h-10 w-10 place-items-center rounded-xl ${stat.tone}`}><Icon className="h-5 w-5" /></div><p className="mt-4 text-sm text-slate-500">{stat.label}</p><p className="mt-1 text-3xl font-bold text-slate-900">{stat.value}</p></article>;
          })}
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Incoming vs outgoing calls</h2>
            <p className="mt-1 text-sm text-slate-500">{period} activity</p>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report?.dailyCalls || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="incoming" name="Incoming" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outgoing" name="Outgoing" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Lead conversion funnel</h2>
            <p className="mt-1 text-sm text-slate-500">Current accessible lead statuses</p>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={report?.leadStatuses || []} dataKey="count" nameKey="_id" innerRadius={55} outerRadius={95} paddingAngle={2} label>
                    {(report?.leadStatuses || []).map((entry, index) => <Cell key={entry._id} fill={colors[index % colors.length]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </article>
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Employee performance</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[400px] text-left text-sm">
                <thead className="border-b border-slate-100 text-xs uppercase text-slate-400"><tr><th className="py-3">Employee</th><th className="py-3">Calls</th><th className="py-3">Answered</th><th className="py-3">Avg sec</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {(report?.employeePerformance || []).map((employee) => <tr key={employee.employeeId}><td className="py-3 font-semibold text-slate-700">{employee.name || "Account unavailable"}</td><td className="py-3">{employee.calls}</td><td className="py-3">{employee.answered}</td><td className="py-3">{Math.round(employee.averageDuration || 0)}</td></tr>)}
                  {!report?.employeePerformance?.length && <tr><td colSpan="4" className="py-8 text-center text-slate-500">No call activity for this period.</td></tr>}
                </tbody>
              </table>
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Follow-up completion</h2>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[["Pending", followUps.pending || 0, "text-indigo-700 bg-indigo-50"], ["Completed", followUps.completed || 0, "text-emerald-700 bg-emerald-50"], ["Overdue", followUps.overdue || 0, "text-rose-700 bg-rose-50"]].map(([label, value, tone]) => <div key={label} className={`rounded-xl p-4 ${tone}`}><p className="text-sm font-semibold">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>)}
            </div>
            <p className="mt-5 text-sm text-slate-500">Average call duration: {Math.round(calls.averageDuration || 0)} seconds · Answered {calls.answered || 0} / {calls.completed || 0} completed calls.</p>
          </article>
        </section>

        {user.role === "SUPER_ADMIN" && !branchId && Boolean(report?.branchPerformance?.length) && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Branch-wise performance</h2>
            <div className="mt-4 grid gap-3 md:grid-cols-3">{report.branchPerformance.map((branch) => <div key={branch.branchId} className="rounded-xl bg-slate-50 p-4"><p className="font-semibold text-slate-800">{branch.name}</p><p className="mt-2 text-sm text-slate-500">{branch.calls} calls · {branch.answered} answered</p></div>)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
