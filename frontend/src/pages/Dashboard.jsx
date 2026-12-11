import { useEffect, useMemo, useState } from "react";
import { Activity, Building2, CalendarCheck, Phone, UserRoundCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const roleLabels = {
  SUPER_ADMIN: "Super Admin",
  BRANCH_ADMIN: "Branch Admin",
  TEAM_LEADER: "Team Leader",
  EMPLOYEE: "Employee"
};

function MetricCard({ label, value, icon: Icon, tone }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></div>
      <p className="mt-4 text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-slate-900">{value ?? "—"}</p>
    </article>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [leadTotal, setLeadTotal] = useState(0);
  const [branchTotal, setBranchTotal] = useState(null);
  const [employeeTotal, setEmployeeTotal] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const requests = [
      api.get("/reports/summary"),
      api.get("/leads", { params: { limit: 1 } })
    ];
    if (["SUPER_ADMIN", "BRANCH_ADMIN"].includes(user.role)) requests.push(api.get("/branches"));
    if (["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"].includes(user.role)) requests.push(api.get("/employees", { params: { active: true } }));

    Promise.all(requests)
      .then((responses) => {
        if (!active) return;
        setReport(responses[0].data);
        setLeadTotal(responses[1].data.total);
        let responseIndex = 2;
        if (["SUPER_ADMIN", "BRANCH_ADMIN"].includes(user.role)) {
          setBranchTotal(responses[responseIndex].data.branches.length);
          responseIndex += 1;
        }
        if (["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"].includes(user.role)) {
          const staff = responses[responseIndex].data.employees;
          setEmployeeTotal(staff.filter((item) => item.role === "EMPLOYEE").length);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Unable to load dashboard metrics");
      });
    return () => { active = false; };
  }, [user.role]);

  const convertedCount = useMemo(
    () => report?.leadStatuses?.find((item) => item._id === "Converted")?.count || 0,
    [report]
  );
  const stats = [
    ...(branchTotal !== null ? [{ label: "Branches", value: branchTotal, icon: Building2, tone: "bg-indigo-50 text-indigo-600" }] : []),
    ...(employeeTotal !== null ? [{ label: user.role === "TEAM_LEADER" ? "Team employees" : "Employees", value: employeeTotal, icon: Users, tone: "bg-sky-50 text-sky-600" }] : []),
    { label: user.role === "EMPLOYEE" ? "My leads" : "Accessible leads", value: leadTotal, icon: Activity, tone: "bg-violet-50 text-violet-600" },
    { label: "Calls", value: report?.calls.total ?? 0, icon: Phone, tone: "bg-emerald-50 text-emerald-600" },
    { label: "Answered calls", value: report?.calls.answered ?? 0, icon: UserRoundCheck, tone: "bg-teal-50 text-teal-600" },
    { label: "Converted leads", value: convertedCount, icon: Activity, tone: "bg-rose-50 text-rose-600" },
    { label: "Pending follow-ups", value: report?.followUps.pending ?? 0, icon: CalendarCheck, tone: "bg-amber-50 text-amber-600" }
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-indigo-800 p-7 text-white shadow-xl sm:p-10">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-indigo-200">{roleLabels[user.role]} workspace</p>
            <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Welcome, {user.name}</h1>
            <p className="mt-3 text-sm text-indigo-100 sm:text-base">Connect. Communicate. Convert. Your workspace metrics reflect data you’re authorized to see.</p>
          </div>
          {user.isDemo && <div className="mt-5 inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-100">DEMO DATA · No real calls are placed</div>}
        </section>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => <MetricCard key={stat.label} {...stat} />)}
        </section>

        <section className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Quick access</h2>
            <p className="mt-1 text-sm text-slate-500">Continue your daily work.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/leads" className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700">{user.role === "EMPLOYEE" ? "Open my leads" : "Manage leads"}</Link>
              <Link to="/calling" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">Open calling interface</Link>
              <Link to="/follow-ups" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">View follow-ups</Link>
              <Link to="/reports" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">View reports</Link>
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Calling activity</h2>
            <p className="mt-1 text-sm text-slate-500">Recent 30-day organization or personal totals.</p>
            <div className="mt-5 flex items-end gap-3">
              <div className="flex-1 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold text-indigo-700">Incoming</p><p className="mt-1 text-2xl font-bold text-indigo-950">{report?.calls.incoming ?? 0}</p></div>
              <div className="flex-1 rounded-xl bg-sky-50 p-4"><p className="text-xs font-semibold text-sky-700">Outgoing</p><p className="mt-1 text-2xl font-bold text-sky-950">{report?.calls.outgoing ?? 0}</p></div>
              <div className="flex-1 rounded-xl bg-emerald-50 p-4"><p className="text-xs font-semibold text-emerald-700">Avg duration</p><p className="mt-1 text-2xl font-bold text-emerald-950">{Math.round(report?.calls.averageDuration || 0)}s</p></div>
            </div>
          </article>
        </section>

        {user.role === "SUPER_ADMIN" && (
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/settings/telephony" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">Central telephony settings</Link>
            <Link to="/recordings" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">Authorized recordings</Link>
          </div>
        )}
      </div>
    </main>
  );
}
