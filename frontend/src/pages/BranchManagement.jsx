import { useEffect, useState } from "react";
import { Building2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const emptyBranch = {
  name: "",
  code: "",
  location: "",
  contact: "",
  status: "ACTIVE"
};

export default function BranchManagement() {
  const { user } = useAuth();
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(emptyBranch);
  const [editingId, setEditingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState("");

  const loadBranches = async () => {
    setError("");
    try {
      const { data } = await api.get("/branches");
      setBranches(data.branches);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load branches");
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  const openCreate = () => {
    setForm(emptyBranch);
    setEditingId(null);
    setModalOpen(true);
  };

  const openEdit = (branch) => {
    setForm({
      name: branch.name,
      code: branch.code,
      location: branch.location,
      contact: branch.contact || "",
      status: branch.status
    });
    setEditingId(branch._id);
    setModalOpen(true);
  };

  const submitBranch = async (event) => {
    event.preventDefault();
    setError("");
    try {
      if (editingId) {
        await api.put(`/branches/${editingId}`, form);
      } else {
        await api.post("/branches", form);
      }
      setModalOpen(false);
      await loadBranches();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save branch");
    }
  };

  const deleteBranch = async (branch) => {
    if (!window.confirm(`Delete ${branch.name}?`)) return;
    try {
      await api.delete(`/branches/${branch._id}`);
      await loadBranches();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete branch");
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-indigo-600">Branch Operations</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Branch Management</h1>
          </div>
          {user.role === "SUPER_ADMIN" && (
            <button onClick={openCreate} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700">
              <Plus className="h-5 w-5" /> Add branch
            </button>
          )}
        </div>

        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => (
            <article key={branch._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Building2 className="h-5 w-5" />
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${branch.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {branch.status}
                </span>
              </div>
              <h2 className="mt-5 text-lg font-bold text-slate-900">{branch.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{branch.location}</p>
              <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                <Users className="h-4 w-4" /> {branch.employeeCount} employees
                <span className="ml-auto font-mono text-xs font-bold text-slate-400">{branch.code}</span>
              </div>
              {user.role === "SUPER_ADMIN" && (
                <div className="mt-4 flex gap-2">
                  <button onClick={() => openEdit(branch)} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button onClick={() => deleteBranch(branch)} className="grid w-10 place-items-center rounded-lg border border-red-100 text-red-600 hover:bg-red-50" aria-label={`Delete ${branch.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>

        {branches.length === 0 && !error && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">No branches available.</div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={submitBranch} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-slate-900">{editingId ? "Edit branch" : "Create branch"}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ["name", "Branch name"],
                ["code", "Branch code"],
                ["location", "Location"],
                ["contact", "Contact"]
              ].map(([field, label]) => (
                <label key={field} className="text-sm font-semibold text-slate-700">
                  {label}
                  <input
                    required={field !== "contact"}
                    value={form[field]}
                    onChange={(event) => setForm({ ...form, [field]: event.target.value })}
                    className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-indigo-500"
                  />
                </label>
              ))}
              <label className="text-sm font-semibold text-slate-700">
                Status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3">
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700">Cancel</button>
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Save branch</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
