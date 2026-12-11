import { useEffect, useState } from "react";
import { AlertTriangle, Save, ShieldCheck } from "lucide-react";
import { api } from "../services/api";

export default function TelephonySettings() {
  const [form, setForm] = useState({
    provider: "DEMO",
    incomingNumber: "+1-800-555-0100",
    outgoingNumber: "+1-800-555-0101"
  });
  const [credentialsConfigured, setCredentialsConfigured] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/telephony/config")
      .then(({ data }) => {
        setForm({
          provider: data.config.provider,
          incomingNumber: data.config.incomingNumber,
          outgoingNumber: data.config.outgoingNumber
        });
        setCredentialsConfigured(data.config.credentialsConfigured);
      })
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load telephony settings"))
      .finally(() => setLoading(false));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.put("/telephony/config", form);
      setCredentialsConfigured(data.config.credentialsConfigured);
      setMessage(data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to save telephony settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-4xl">
        <div><p className="text-sm font-bold text-indigo-600">Organization Settings</p><h1 className="mt-1 text-3xl font-bold text-slate-900">Central Telephony</h1><p className="mt-2 text-slate-500">One central incoming number and one central outgoing number for the organization.</p></div>
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {message && <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}
        <form onSubmit={save} className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm"><strong>Demo mode is active.</strong> The calling interface simulates calls only. Selecting a provider does not place real phone calls; a provider adapter and verified credentials are still required.</p>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">Provider
              <select value={form.provider} onChange={(event) => setForm({ ...form, provider: event.target.value })} className="mt-2 h-12 w-full rounded-lg border border-slate-200 px-3 font-normal" disabled={loading}>
                <option value="DEMO">Demo simulator</option>
                <option value="EXOTEL">Exotel (adapter pending)</option>
                <option value="PLIVO">Plivo (adapter pending)</option>
              </select>
            </label>
            <div className="flex items-end rounded-xl bg-slate-50 p-4 text-sm">
              <ShieldCheck className="mr-3 h-5 w-5 text-emerald-600" />
              <span><strong className="block text-slate-800">{credentialsConfigured ? "Provider credentials detected" : "No provider credentials detected"}</strong><span className="text-xs text-slate-500">Secret values are read only from backend environment variables.</span></span>
            </div>
            <label className="text-sm font-semibold text-slate-700">Central incoming number
              <input required value={form.incomingNumber} onChange={(event) => setForm({ ...form, incomingNumber: event.target.value })} className="mt-2 h-12 w-full rounded-lg border border-slate-200 px-3 font-mono font-normal" />
            </label>
            <label className="text-sm font-semibold text-slate-700">Central outgoing number
              <input required value={form.outgoingNumber} onChange={(event) => setForm({ ...form, outgoingNumber: event.target.value })} className="mt-2 h-12 w-full rounded-lg border border-slate-200 px-3 font-mono font-normal" />
            </label>
          </div>
          <button type="submit" disabled={saving || loading} className="mt-7 flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white hover:bg-indigo-700 disabled:opacity-50"><Save className="h-4 w-4" />{saving ? "Saving..." : "Save settings"}</button>
        </form>
      </div>
    </main>
  );
}
