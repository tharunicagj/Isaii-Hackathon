import { useEffect, useMemo, useState } from "react";
import { UserPlus, Users, Pencil, UserX, UserCheck } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const blankEmployee = {
  name: "",
  email: "",
  password: "",
  role: "EMPLOYEE",
  branchId: ""
};

const roleLabels = {
  SUPER_ADMIN: "Super Admin",
  BRANCH_ADMIN: "Branch Admin",
  TEAM_LEADER: "Team Leader",
  EMPLOYEE: "Employee"
};

export default function EmployeeManagement() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(blankEmployee);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadBranches = async () => {
    try {
      const { data } = await api.get("/branches");
      setBranches(data.branches);
      if (!isSuperAdmin && data.branches[0]) {
        setBranchId(String(data.branches[0]._id));
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load branches");
    }
  };

  const loadEmployees = async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const { data } = await api.get("/employees", { params });
      setEmployees(data.employees);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load employees");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [branchId]);

  const visibleEmployees = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return employees;
    return employees.filter((employee) =>
      [employee.name, employee.email, employee.employeeId, employee.extension, employee.role]
        .some((value) => String(value || "").toLowerCase().includes(term))
    );
  }, [employees, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...blankEmployee, branchId: isSuperAdmin ? branchId : "" });
    setError("");
    setModalOpen(true);
  };

  const openEdit = (employee) => {
    setEditingId(employee.id);
    setForm({
      name: employee.name,
      email: employee.email,
      password: "",
      role: employee.role,
      branchId: employee.branch?.id || employee.branchId || ""
    });
    setError("");
    setModalOpen(true);
  };

  const saveEmployee = async (event) => {
    event.preventDefault();
    setError("");
    try {
      if (editingId) {
        await api.put(`/employees/${editingId}`, {
          name: form.name,
          email: form.email,
          role: form.role
        });
      } else {
        await api.post("/employees", form);
      }
      setModalOpen(false);
      await loadEmployees();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save employee");
    }
  };

  const setEmployeeActive = async (employee) => {
    const action = employee.isActive ? "deactivate" : "activate";
    if (!window.confirm(`${action === "deactivate" ? "Deactivate" : "Activate"} ${employee.name}?`)) return;
    setError("");
    try {
      if (employee.isActive) {
        await api.delete(`/employees/${employee.id}`);
      } else {
        await api.patch(`/employees/${employee.id}/activate`);
      }
      await loadEmployees();
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to ${action} employee`);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">People Operations</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Employee Management</h1>
            <p className="mt-2 text-slate-500">Manage branch accounts and automatically generated extensions.</p>
          </div>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700">
            <UserPlus className="h-5 w-5" /> Add employee
          </button>
        </div>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            {isSuperAdmin && (
              <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
              </select>
            )}
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, employee ID, extension..."
              className="h-11 flex-1 rounded-lg border border-slate-200 px-4 text-sm outline-none focus:border-indigo-500"
            />
            <div className="flex items-center gap-2 px-2 text-sm text-slate-500">
              <Users className="h-4 w-4" /> {visibleEmployees.length} accounts
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-3">Employee</th>
                  <th className="px-3 py-3">Employee ID</th>
                  <th className="px-3 py-3">Role / Team</th>
                  <th className="px-3 py-3">Branch</th>
                  <th className="px-3 py-3">Extension</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEmployees.map((employee) => (
                  <tr key={employee.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-4">
                      <p className="font-semibold text-slate-800">{employee.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{employee.email}</p>
                    </td>
                    <td className="px-3 py-4 font-mono text-xs text-slate-600">{employee.employeeId}</td>
                    <td className="px-3 py-4">
                      <p className="font-medium text-slate-700">{roleLabels[employee.role]}</p>
                      <p className="mt-1 text-xs text-slate-500">{employee.team?.name || "Unassigned"}</p>
                    </td>
                    <td className="px-3 py-4 text-slate-600">{employee.branch?.name || "—"}</td>
                    <td className="px-3 py-4 font-mono font-semibold text-indigo-700">{employee.extension || "—"}</td>
                    <td className="px-3 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${employee.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                        {employee.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => openEdit(employee)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-white" aria-label={`Edit ${employee.name}`}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => setEmployeeActive(employee)} className={`rounded-lg border p-2 ${employee.isActive ? "border-red-100 text-red-600 hover:bg-red-50" : "border-emerald-100 text-emerald-700 hover:bg-emerald-50"}`} aria-label={`${employee.isActive ? "Deactivate" : "Activate"} ${employee.name}`}>
                          {employee.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && visibleEmployees.length === 0 && (
                  <tr><td colSpan="7" className="py-12 text-center text-slate-500">No employees found.</td></tr>
                )}
              </tbody>
            </table>
            {loading && <div className="py-10 text-center text-sm text-slate-500">Loading employee accounts...</div>}
          </div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={saveEmployee} className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">{editingId ? "Edit employee" : "Create employee account"}</h2>
            <p className="mt-1 text-sm text-slate-500">Employee ID and extension are generated by the server.</p>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold text-slate-700">Full name
                <input required minLength="2" maxLength="100" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal outline-none focus:border-indigo-500" />
              </label>
              <label className="block text-sm font-semibold text-slate-700">Email
                <input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal outline-none focus:border-indigo-500" />
              </label>
              {!editingId && (
                <label className="block text-sm font-semibold text-slate-700">Temporary password
                  <input required minLength="8" maxLength="72" type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal outline-none focus:border-indigo-500" />
                </label>
              )}
              <label className="block text-sm font-semibold text-slate-700">Role
                <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                  <option value="EMPLOYEE">Employee</option>
                  <option value="TEAM_LEADER">Team Leader</option>
                  {isSuperAdmin && <option value="BRANCH_ADMIN">Branch Admin</option>}
                </select>
              </label>
              {isSuperAdmin && !editingId && (
                <label className="block text-sm font-semibold text-slate-700">Branch
                  <select required value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 font-normal">
                    <option value="">Choose a branch</option>
                    {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">{editingId ? "Save changes" : "Create account"}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
