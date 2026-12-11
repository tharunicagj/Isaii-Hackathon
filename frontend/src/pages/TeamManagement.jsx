import { useEffect, useMemo, useState } from "react";
import { Plus, UsersRound, Pencil, UserRoundCog, Trash2 } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const emptyTeam = { name: "", code: "", branchId: "", leaderId: "" };

export default function TeamManagement() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const canManage = ["SUPER_ADMIN", "BRANCH_ADMIN"].includes(user.role);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [teams, setTeams] = useState([]);
  const [branchUsers, setBranchUsers] = useState([]);
  const [form, setForm] = useState(emptyTeam);
  const [editingId, setEditingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [membersTeam, setMembersTeam] = useState(null);
  const [selectedMembers, setSelectedMembers] = useState([]);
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

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const [teamResponse, userResponse] = await Promise.all([
        api.get("/teams", { params }),
        api.get("/employees", { params })
      ]);
      setTeams(teamResponse.data.teams);
      setBranchUsers(userResponse.data.employees);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load team information");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadBranches(); }, []);
  useEffect(() => { loadData(); }, [branchId]);

  const leaders = useMemo(
    () => branchUsers.filter((member) =>
      member.role === "TEAM_LEADER" &&
      member.isActive &&
      (!isSuperAdmin || (form.branchId && String(member.branch?.id || member.branchId) === String(form.branchId)))
    ),
    [branchUsers, form.branchId, isSuperAdmin]
  );
  const employees = useMemo(
    () => branchUsers.filter((member) => member.role === "EMPLOYEE" && member.isActive),
    [branchUsers]
  );

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyTeam, branchId: isSuperAdmin ? branchId : "" });
    setError("");
    setModalOpen(true);
  };

  const openEdit = (team) => {
    setEditingId(team.id);
    setForm({
      name: team.name,
      code: team.code,
      branchId: team.branchId,
      leaderId: team.leader?.id || ""
    });
    setError("");
    setModalOpen(true);
  };

  const saveTeam = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const payload = {
        name: form.name,
        code: form.code,
        leaderId: form.leaderId || null,
        ...(isSuperAdmin && !editingId ? { branchId: form.branchId } : {})
      };
      if (editingId) await api.put(`/teams/${editingId}`, payload);
      else await api.post("/teams", payload);
      setModalOpen(false);
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save team");
    }
  };

  const openMembers = async (team) => {
    setMembersTeam(team);
    setError("");
    try {
      const { data } = await api.get("/employees", { params: { branchId: team.branchId } });
      setBranchUsers(data.employees);
      setSelectedMembers(
        data.employees
          .filter((employee) =>
            employee.role === "EMPLOYEE" &&
            String(employee.team?.id || employee.teamId) === String(team.id)
          )
          .map((employee) => employee.id)
      );
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load team members");
      setMembersTeam(null);
    }
  };

  const toggleMember = (employeeId) => {
    setSelectedMembers((current) =>
      current.includes(employeeId)
        ? current.filter((id) => id !== employeeId)
        : [...current, employeeId]
    );
  };

  const saveMembers = async () => {
    try {
      await api.put(`/teams/${membersTeam.id}/members`, { memberIds: selectedMembers });
      setMembersTeam(null);
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to assign team members");
    }
  };

  const removeTeam = async (team) => {
    if (!window.confirm(`Delete team ${team.name}? Employee accounts will be retained.`)) return;
    try {
      await api.delete(`/teams/${team.id}`);
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete team");
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">People Operations</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">{canManage ? "Team Management" : "My Team"}</h1>
            <p className="mt-2 text-slate-500">Organize branch employees under team leaders.</p>
          </div>
          {canManage && (
            <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700">
              <Plus className="h-5 w-5" /> Create team
            </button>
          )}
        </div>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        {isSuperAdmin && (
          <div className="mt-6">
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 min-w-64 rounded-lg border border-slate-200 bg-white px-3 text-sm">
              <option value="">All branches</option>
              {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
            </select>
          </div>
        )}

        <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => {
            const members = branchUsers.filter((member) =>
              member.role === "EMPLOYEE" &&
              String(member.team?.id || member.teamId) === String(team.id)
            );
            return (
              <article key={team.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><UsersRound className="h-5 w-5" /></div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-bold text-slate-600">{team.code}</span>
                </div>
                <h2 className="mt-5 text-lg font-bold text-slate-900">{team.name}</h2>
                {team.branch?.name && <p className="mt-1 text-sm text-slate-500">{team.branch.name}</p>}
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Team leader</p>
                  <p className="mt-1 font-semibold text-slate-700">{team.leader?.name || "Not assigned"}</p>
                </div>
                <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
                  <span>{team.memberCount} active members</span>
                  <span className="text-xs text-slate-400">{team.isActive ? "Active" : "Inactive"}</span>
                </div>
                {members.length > 0 && (
                  <p className="mt-3 truncate text-xs text-slate-500">{members.map((member) => member.name).join(", ")}</p>
                )}
                {canManage && (
                  <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2 border-t border-slate-100 pt-4">
                    <button onClick={() => openMembers(team)} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                      <UserRoundCog className="h-4 w-4" /> Members
                    </button>
                    <button onClick={() => openEdit(team)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" aria-label={`Edit ${team.name}`}><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => removeTeam(team)} className="rounded-lg border border-red-100 p-2 text-red-600 hover:bg-red-50" aria-label={`Delete ${team.name}`}><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {!loading && teams.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No teams found.</div>
        )}
        {loading && <div className="mt-8 text-center text-sm text-slate-500">Loading teams...</div>}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveTeam} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">{editingId ? "Edit team" : "Create team"}</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold text-slate-700">Team name
                <input required minLength="2" maxLength="100" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold text-slate-700">Team code
                <input required minLength="2" maxLength="20" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-mono font-normal" />
              </label>
              {isSuperAdmin && !editingId && (
                <label className="block text-sm font-semibold text-slate-700">Branch
                  <select required value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                    <option value="">Choose a branch</option>
                    {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-sm font-semibold text-slate-700">Team leader
                <select value={form.leaderId} onChange={(event) => setForm({ ...form, leaderId: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  <option value="">No leader assigned</option>
                  {leaders.map((leader) => <option key={leader.id} value={leader.id}>{leader.name} — {leader.employeeId}</option>)}
                </select>
              </label>
              {leaders.length === 0 && <p className="text-xs text-amber-700">Create an active team leader employee account first.</p>}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save team</button>
            </div>
          </form>
        </div>
      )}

      {membersTeam && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <section className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">Assign team members</h2>
            <p className="mt-1 text-sm text-slate-500">{membersTeam.name} · Select active employees. Reassigning moves them from their current team.</p>
            <div className="mt-5 max-h-80 space-y-2 overflow-y-auto">
              {employees.map((employee) => (
                <label key={employee.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 p-3 hover:bg-slate-50">
                  <input type="checkbox" checked={selectedMembers.includes(employee.id)} onChange={() => toggleMember(employee.id)} className="h-4 w-4 accent-indigo-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{employee.name}</span>
                    <span className="block truncate text-xs text-slate-500">{employee.employeeId} · {employee.team?.name || (employee.teamId ? "Assigned to another team" : "Unassigned")}</span>
                  </span>
                  <span className="font-mono text-xs text-indigo-700">{employee.extension}</span>
                </label>
              ))}
              {employees.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No active employees in this branch.</p>}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setMembersTeam(null)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button onClick={saveMembers} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save members</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
