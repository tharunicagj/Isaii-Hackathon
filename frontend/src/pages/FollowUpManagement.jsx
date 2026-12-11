import { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Plus } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const blankFollowUp = { leadId: "", assignedTo: "", dueAt: "", note: "", priority: "Medium", branchId: "" };

export default function FollowUpManagement() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const canAssign = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"].includes(user.role);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [filter, setFilter] = useState("pending");
  const [followUps, setFollowUps] = useState([]);
  const [leads, setLeads] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blankFollowUp);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadBranches = async () => {
    try {
      const { data } = await api.get("/branches");
      setBranches(data.branches);
      if (!isSuperAdmin && data.branches[0]) setBranchId(String(data.branches[0]._id));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load branches");
    }
  };

  const loadFollowUps = async () => {
    setLoading(true);
    setError("");
    try {
      const params = { filter, limit: 100 };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const { data } = await api.get("/follow-ups", { params });
      setFollowUps(data.followUps);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load follow-ups");
    } finally {
      setLoading(false);
    }
  };

  const loadFormOptions = async () => {
    if (isSuperAdmin && !branchId) {
      setLeads([]);
      setAssignees([]);
      return;
    }
    try {
      const params = { limit: 100 };
      if (isSuperAdmin) params.branchId = branchId;
      const [leadResponse, assigneeResponse] = await Promise.all([
        api.get("/leads", { params }),
        canAssign ? api.get("/leads/assignable-users", { params }) : Promise.resolve({ data: { users: [] } })
      ]);
      setLeads(leadResponse.data.leads);
      setAssignees(assigneeResponse.data.users);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load follow-up options");
    }
  };

  useEffect(() => { loadBranches(); }, []);
  useEffect(() => { loadFollowUps(); }, [branchId, filter]);
  useEffect(() => { loadFormOptions(); }, [branchId]);

  const openCreate = () => {
    setForm({ ...blankFollowUp, branchId: isSuperAdmin ? branchId : "" });
    setModalOpen(true);
    setError("");
  };

  const saveFollowUp = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const payload = {
        ...form,
        dueAt: new Date(form.dueAt).toISOString(),
        ...(isSuperAdmin ? { branchId: form.branchId } : {}),
        ...(canAssign && form.assignedTo ? { assignedTo: form.assignedTo } : {})
      };
      if (!canAssign) delete payload.assignedTo;
      await api.post("/follow-ups", payload);
      setModalOpen(false);
      await loadFollowUps();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to create follow-up");
    }
  };

  const complete = async (followUp) => {
    try {
      await api.patch(`/follow-ups/${followUp._id}/complete`);
      await loadFollowUps();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to complete follow-up");
    }
  };

  const tabs = [
    ["pending", "Pending"],
    ["today", "Today"],
    ["overdue", "Overdue"],
    ["completed", "Completed"],
    ["all", "All"]
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">Customer Operations</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Follow-ups</h1>
            <p className="mt-2 text-slate-500">Manage scheduled customer callbacks and reminders.</p>
          </div>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700"><Plus className="h-5 w-5" /> Add follow-up</button>
        </div>
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {tabs.map(([value, label]) => <button key={value} onClick={() => setFilter(value)} className={`rounded-lg px-3 py-2 text-sm font-semibold ${filter === value ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{label}</button>)}
            </div>
            {isSuperAdmin && (
              <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm">
                <option value="">All branches</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
              </select>
            )}
          </div>
          <div className="mt-5 space-y-3">
            {followUps.map((followUp) => {
              const isOverdue = followUp.status === "PENDING" && new Date(followUp.dueAt) < new Date();
              return (
                <article key={followUp._id} className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-100 p-4 hover:bg-slate-50/60">
                  <span className={`grid h-10 w-10 place-items-center rounded-full ${isOverdue ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-indigo-600"}`}><CalendarClock className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">{followUp.leadId?.customerName || "Customer follow-up"}</p>
                    <p className="mt-1 text-sm text-slate-500">{followUp.note}</p>
                    <p className="mt-1 text-xs text-slate-400">{followUp.leadId?.phone || "No linked lead"} · {followUp.branchId?.name || ""} · Assigned to {followUp.assignedTo?.name || "—"}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-semibold ${isOverdue ? "text-rose-700" : "text-slate-700"}`}>{new Date(followUp.dueAt).toLocaleString()}</p>
                    <p className="mt-1 text-xs text-slate-500">{followUp.status} · {followUp.priority}</p>
                  </div>
                  {followUp.status === "PENDING" && (
                    <button onClick={() => complete(followUp)} className="flex items-center gap-2 rounded-lg border border-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"><CheckCircle2 className="h-4 w-4" /> Complete</button>
                  )}
                </article>
              );
            })}
            {!loading && followUps.length === 0 && <div className="py-12 text-center text-sm text-slate-500">No follow-ups in this view.</div>}
            {loading && <div className="py-10 text-center text-sm text-slate-500">Loading follow-ups...</div>}
          </div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveFollowUp} className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">Create follow-up</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold text-slate-700">Lead (optional)
                <select value={form.leadId} onChange={(event) => setForm({ ...form, leadId: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal"><option value="">No linked lead</option>{leads.map((lead) => <option key={lead._id} value={lead._id}>{lead.customerName} · {lead.phone}</option>)}</select>
              </label>
              {isSuperAdmin && <label className="block text-sm font-semibold text-slate-700">Branch
                <select required value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal"><option value="">Choose a branch</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}</select>
              </label>}
              {canAssign && <label className="block text-sm font-semibold text-slate-700">Assign to
                <select value={form.assignedTo} onChange={(event) => setForm({ ...form, assignedTo: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal"><option value="">Use current owner</option>{assignees.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}</select>
              </label>}
              <label className="block text-sm font-semibold text-slate-700">Due date and time
                <input required type="datetime-local" value={form.dueAt} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold text-slate-700">Priority
                <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal"><option>Low</option><option>Medium</option><option>High</option></select>
              </label>
              <label className="block text-sm font-semibold text-slate-700">Note
                <textarea required maxLength="1000" rows="3" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-200 p-3 font-normal" />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save follow-up</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
