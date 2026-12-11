import { useEffect, useState } from "react";
import { Search, UsersRound } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function CustomerDatabase() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/branches")
      .then(({ data }) => {
        setBranches(data.branches);
        if (!isSuperAdmin && data.branches[0]) setBranchId(String(data.branches[0]._id));
      })
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load branches"));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = { page, limit: 25 };
    if (isSuperAdmin && branchId) params.branchId = branchId;
    if (search.trim()) params.q = search.trim();
    api.get("/leads/customers", { params })
      .then(({ data }) => {
        if (!active) return;
        setCustomers(data.customers);
        setTotal(data.total);
        setPages(data.pages);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Unable to load customers");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [branchId, page, search]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="text-sm font-bold text-indigo-600">Customer Relationship Management</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Customer Database</h1>
          <p className="mt-2 text-slate-500">Customers are created when leads are converted.</p>
        </div>
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            {isSuperAdmin && (
              <select value={branchId} onChange={(event) => { setBranchId(event.target.value); setPage(1); }} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
                <option value="">All branches</option>
                {branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
              </select>
            )}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
              <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search customers..." className="h-11 w-full rounded-lg border border-slate-200 pl-10 pr-4 text-sm outline-none focus:border-indigo-500" />
            </div>
            <div className="flex items-center gap-2 px-2 text-sm text-slate-500"><UsersRound className="h-4 w-4" />{total} customers</div>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <tr><th className="px-3 py-3">Customer</th><th className="px-3 py-3">Company</th><th className="px-3 py-3">Location</th><th className="px-3 py-3">Branch</th><th className="px-3 py-3">Owner</th><th className="px-3 py-3">Converted</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => (
                  <tr key={customer._id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-4"><p className="font-semibold text-slate-800">{customer.name}</p><p className="mt-1 text-xs text-slate-500">{customer.phone}{customer.email ? ` · ${customer.email}` : ""}</p></td>
                    <td className="px-3 py-4 text-slate-600">{customer.companyName || "—"}</td>
                    <td className="px-3 py-4 text-slate-600">{customer.location || "—"}</td>
                    <td className="px-3 py-4 text-slate-600">{customer.branchId?.name || "—"}</td>
                    <td className="px-3 py-4 text-slate-600">{customer.ownerId?.name || "Unassigned"}</td>
                    <td className="px-3 py-4 text-slate-600">{new Date(customer.convertedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
                {!loading && customers.length === 0 && <tr><td colSpan="6" className="py-12 text-center text-slate-500">No customers found. Convert a lead to add a customer.</td></tr>}
              </tbody>
            </table>
            {loading && <div className="py-10 text-center text-sm text-slate-500">Loading customers...</div>}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Previous</button>
            <button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Next</button>
          </div>
        </section>
      </div>
    </main>
  );
}
