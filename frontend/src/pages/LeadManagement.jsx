import { useEffect, useMemo, useState } from "react";
import { Download, Eye, FileUp, Pencil, Plus, UserRoundCheck, X } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const statuses = ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Lost"];
const priorities = ["Low", "Medium", "High"];
const emptyLead = {
  customerName: "",
  phone: "",
  email: "",
  companyName: "",
  location: "",
  source: "Other",
  status: "New",
  priority: "Medium",
  assignedTo: "",
  nextFollowUpAt: "",
  notes: "",
  branchId: ""
};

function localDateValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function LeadManagement() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const canAssign = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"].includes(user.role);
  const canArchive = ["SUPER_ADMIN", "BRANCH_ADMIN"].includes(user.role);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [leads, setLeads] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(emptyLead);
  const [detailsLead, setDetailsLead] = useState(null);
  const [note, setNote] = useState("");
  const [assignLead, setAssignLead] = useState(null);
  const [assigneeId, setAssigneeId] = useState("");

  const loadBranches = async () => {
    try {
      const { data } = await api.get("/branches");
      setBranches(data.branches);
      if (!isSuperAdmin && data.branches[0]) setBranchId(String(data.branches[0]._id));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load branches");
    }
  };

  const loadLeads = async () => {
    setLoading(true);
    setError("");
    try {
      const params = { page, limit: 20 };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      if (query.trim()) params.q = query.trim();
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get("/leads", { params });
      setLeads(data.leads);
      setPages(data.pages);
      setTotal(data.total);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load leads");
    } finally {
      setLoading(false);
    }
  };

  const loadAssignees = async (targetBranchId = branchId) => {
    if (!canAssign) return;
    if (isSuperAdmin && !targetBranchId) {
      setAssignees([]);
      return;
    }
    try {
      const params = {};
      if (isSuperAdmin) params.branchId = targetBranchId;
      const { data } = await api.get("/leads/assignable-users", { params });
      setAssignees(data.users);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load assignable employees");
    }
  };

  useEffect(() => { loadBranches(); }, []);
  useEffect(() => { loadLeads(); }, [branchId, page, query, statusFilter]);
  useEffect(() => { loadAssignees(); }, [branchId]);

  const openCreate = () => {
    setEditingLead(null);
    setForm({ ...emptyLead, branchId: isSuperAdmin ? branchId : "" });
    setError("");
    setModalOpen(true);
  };

  const openEdit = (lead) => {
    setEditingLead(lead);
    setForm({
      customerName: lead.customerName,
      phone: lead.phone,
      email: lead.email || "",
      companyName: lead.companyName || "",
      location: lead.location || "",
      source: lead.source || "Other",
      status: lead.status,
      priority: lead.priority || "Medium",
      assignedTo: lead.assignedTo?._id || "",
      nextFollowUpAt: localDateValue(lead.nextFollowUpAt),
      notes: lead.notes || "",
      branchId: lead.branchId?._id || branchId
    });
    setError("");
    setModalOpen(true);
  };

  const saveLead = async (event) => {
    event.preventDefault();
    setError("");
    const payload = {
      ...form,
      nextFollowUpAt: form.nextFollowUpAt || null,
      ...(isSuperAdmin && !editingLead ? { branchId: form.branchId } : {})
    };
    if (editingLead?.status === "Converted") delete payload.status;
    if (canAssign && !editingLead && form.assignedTo) payload.assignedTo = form.assignedTo;
    else delete payload.assignedTo;
    try {
      if (editingLead) await api.put(`/leads/${editingLead._id}`, payload);
      else await api.post("/leads", payload);
      setModalOpen(false);
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save lead");
    }
  };

  const showDetails = async (lead) => {
    try {
      const { data } = await api.get(`/leads/${lead._id}`);
      setDetailsLead(data.lead);
      setNote("");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load lead history");
    }
  };

  const addNote = async (event) => {
    event.preventDefault();
    if (!detailsLead || !note.trim()) return;
    try {
      const { data } = await api.post(`/leads/${detailsLead._id}/interactions`, { note: note.trim() });
      setDetailsLead(data.lead);
      setNote("");
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to add note");
    }
  };

  const saveAssignment = async (event) => {
    event.preventDefault();
    try {
      await api.patch(`/leads/${assignLead._id}/assignment`, { assignedTo: assigneeId || null });
      setAssignLead(null);
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to assign lead");
    }
  };

  const convert = async (lead) => {
    if (!window.confirm(`Convert ${lead.customerName} into a customer?`)) return;
    try {
      await api.post(`/leads/${lead._id}/convert`);
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to convert lead");
    }
  };

  const archive = async (lead) => {
    if (!window.confirm(`Archive ${lead.customerName}'s lead?`)) return;
    try {
      await api.delete(`/leads/${lead._id}`);
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to archive lead");
    }
  };

  const importFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    if (isSuperAdmin && branchId) data.append("branchId", branchId);
    setError("");
    try {
      const result = await api.post("/leads/import", data);
      const { imported, rejected } = result.data;
      window.alert(`Imported ${imported} leads; rejected ${rejected}.`);
      await loadLeads();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to import this file");
    } finally {
      event.target.value = "";
    }
  };

  const exportLeads = async () => {
    try {
      const params = {};
      if (isSuperAdmin && branchId) params.branchId = branchId;
      if (statusFilter) params.status = statusFilter;
      const response = await api.get("/leads/export", { params, responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "my-connect-leads.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to export leads");
    }
  };

  const filteredAssignees = useMemo(() => assignees, [assignees]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">Customer Relationship Management</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Lead Management</h1>
            <p className="mt-2 text-slate-500">Assign, track, and convert prospects with interaction history.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["SUPER_ADMIN", "BRANCH_ADMIN"].includes(user.role) && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                <FileUp className="h-4 w-4" /> Import CSV / Excel
                <input type="file" accept=".csv,.xlsx,.xls" onChange={importFile} className="hidden" />
              </label>
            )}
            <button onClick={exportLeads} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700">
              <Plus className="h-5 w-5" /> Add lead
            </button>
          </div>
        </div>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row">
            {isSuperAdmin && (
              <select value={branchId} onChange={(event) => { setBranchId(event.target.value); setPage(1); }} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
              </select>
            )}
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search name, phone, email, company..." className="h-11 flex-1 rounded-lg border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500" />
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
              <option value="">All statuses</option>
              {[...statuses, "Converted"].map((status) => <option key={status}>{status}</option>)}
            </select>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
            <span>{total} leads</span>
            <span>Page {page} of {Math.max(pages, 1)}</span>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-3">Prospect</th>
                  <th className="px-3 py-3">Branch</th>
                  <th className="px-3 py-3">Owner</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Next follow-up</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-4">
                      <p className="font-semibold text-slate-800">{lead.customerName}</p>
                      <p className="mt-1 text-xs text-slate-500">{lead.phone}{lead.companyName ? ` · ${lead.companyName}` : ""}</p>
                    </td>
                    <td className="px-3 py-4 text-slate-600">{lead.branchId?.name || "—"}</td>
                    <td className="px-3 py-4 text-slate-600">{lead.assignedTo?.name || "Unassigned"}</td>
                    <td className="px-3 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${lead.priority === "High" ? "bg-rose-50 text-rose-700" : lead.priority === "Low" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}>{lead.priority}</span>
                    </td>
                    <td className="px-3 py-4 text-slate-600">{lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).toLocaleDateString() : "—"}</td>
                    <td className="px-3 py-4">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">{lead.status}</span>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => showDetails(lead)} title="Interaction history" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Eye className="h-4 w-4" /></button>
                        <button onClick={() => openEdit(lead)} title="Edit lead" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                        {canAssign && <button onClick={() => { setAssignLead(lead); setAssigneeId(lead.assignedTo?._id || ""); }} title="Assign lead" className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"><UserRoundCheck className="h-4 w-4" /></button>}
                        {lead.status !== "Converted" && <button onClick={() => convert(lead)} title="Convert to customer" className="rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-50">Convert</button>}
                        {canArchive && <button onClick={() => archive(lead)} title="Archive lead" className="rounded-lg px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50">Archive</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && leads.length === 0 && <tr><td colSpan="7" className="py-12 text-center text-slate-500">No leads found.</td></tr>}
              </tbody>
            </table>
            {loading && <div className="py-10 text-center text-sm text-slate-500">Loading leads...</div>}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Previous</button>
            <button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Next</button>
          </div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveLead} className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div><h2 className="text-xl font-bold text-slate-900">{editingLead ? "Edit lead" : "Create lead"}</h2><p className="mt-1 text-sm text-slate-500">Lead and interaction data is stored in MongoDB.</p></div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ["customerName", "Customer name", true],
                ["phone", "Phone number", true],
                ["email", "Email", false],
                ["companyName", "Company", false],
                ["location", "Location", false],
                ["source", "Lead source", false]
              ].map(([field, label, required]) => (
                <label key={field} className="text-sm font-semibold text-slate-700">{label}
                  <input required={required} type={field === "email" ? "email" : "text"} value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal outline-none focus:border-indigo-500" />
                </label>
              ))}
              <label className="text-sm font-semibold text-slate-700">Priority
                <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select>
              </label>
              {editingLead && <label className="text-sm font-semibold text-slate-700">Status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  {[...statuses, ...(editingLead.status === "Converted" ? ["Converted"] : [])].map((status) => <option key={status} disabled={status === "Converted"}>{status}</option>)}
                </select>
              </label>}
              {!editingLead && canAssign && <label className="text-sm font-semibold text-slate-700">Assign to
                <select value={form.assignedTo} onChange={(event) => setForm({ ...form, assignedTo: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  <option value="">Leave unassigned</option>
                  {filteredAssignees.map((member) => <option key={member._id} value={member._id}>{member.name} · {member.role}</option>)}
                </select>
              </label>}
              {isSuperAdmin && !editingLead && <label className="text-sm font-semibold text-slate-700">Branch
                <select required value={form.branchId} onChange={async (event) => { const selected = event.target.value; setForm({ ...form, branchId: selected, assignedTo: "" }); await loadAssignees(selected); }} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  <option value="">Select a branch</option>
                  {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                </select>
              </label>}
              <label className="text-sm font-semibold text-slate-700">Next follow-up
                <input type="datetime-local" value={form.nextFollowUpAt} onChange={(event) => setForm({ ...form, nextFollowUpAt: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
              </label>
              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Notes
                <textarea rows="3" maxLength="5000" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-200 p-3 font-normal outline-none focus:border-indigo-500" />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save lead</button>
            </div>
          </form>
        </div>
      )}

      {assignLead && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveAssignment} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">Assign lead</h2>
            <p className="mt-1 text-sm text-slate-500">{assignLead.customerName}</p>
            <select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className="mt-5 h-11 w-full rounded-lg border border-slate-200 px-3">
              <option value="">Unassigned</option>
              {assignees.map((member) => <option key={member._id} value={member._id}>{member.name} · {member.role}</option>)}
            </select>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setAssignLead(null)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save assignment</button>
            </div>
          </form>
        </div>
      )}

      {detailsLead && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div><h2 className="text-xl font-bold text-slate-900">{detailsLead.customerName}</h2><p className="mt-1 text-sm text-slate-500">{detailsLead.phone} · {detailsLead.status}</p></div>
              <button onClick={() => setDetailsLead(null)} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <h3 className="mt-6 text-sm font-bold uppercase tracking-wide text-slate-400">Interaction history</h3>
            <div className="mt-3 space-y-3">
              {[...(detailsLead.interactions || [])].reverse().map((interaction, index) => (
                <div key={`${interaction.createdAt}-${index}`} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-sm text-slate-800">{interaction.summary}</p>
                  <p className="mt-1 text-xs text-slate-500">{interaction.actorId?.name || "User"} · {new Date(interaction.createdAt).toLocaleString()}</p>
                </div>
              ))}
              {!detailsLead.interactions?.length && <p className="text-sm text-slate-500">No interactions recorded.</p>}
            </div>
            <form onSubmit={addNote} className="mt-5 border-t border-slate-100 pt-4">
              <label className="text-sm font-semibold text-slate-700">Add note
                <textarea required maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} rows="2" className="mt-2 w-full rounded-lg border border-slate-200 p-3 font-normal" />
              </label>
              <button type="submit" className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Save note</button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
