import { useEffect, useState } from "react";
import { AudioLines, Download, FileAudio, Upload } from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export default function CallRecordings() {
  const { user } = useAuth();
  const isSuperAdmin = user.role === "SUPER_ADMIN";
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [recordings, setRecordings] = useState([]);
  const [calls, setCalls] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const loadData = async () => {
    setError("");
    try {
      const params = { limit: 100 };
      if (isSuperAdmin && branchId) params.branchId = branchId;
      const [recordingResponse, callResponse] = await Promise.all([
        api.get("/recordings", { params }),
        api.get("/calls", { params })
      ]);
      setRecordings(recordingResponse.data.recordings);
      setCalls(callResponse.data.calls.filter((call) => call.status === "COMPLETED"));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load recording metadata");
    }
  };

  useEffect(() => {
    api.get("/branches").then(({ data }) => setBranches(data.branches)).catch((requestError) => setError(requestError.response?.data?.message || "Unable to load branches"));
  }, []);
  useEffect(() => { loadData(); }, [branchId]);

  const uploadAudio = async (callId, event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    setBusyId(callId);
    setError("");
    try {
      await api.post(`/recordings/${callId}/upload`, formData);
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to store recording");
    } finally {
      setBusyId("");
      event.target.value = "";
    }
  };

  const addSample = async (callId) => {
    setBusyId(callId);
    try {
      await api.post("/recordings/sample-metadata", { callId });
      await loadData();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to create sample metadata");
    } finally {
      setBusyId("");
    }
  };

  const playRecording = async (recording) => {
    try {
      const response = await api.get(`/recordings/${recording.id}/playback`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to play this recording");
    }
  };

  const recordingByCall = new Map(recordings.map((recording) => [String(recording.callId?._id || recording.callId), recording]));

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm font-bold text-indigo-600">Restricted administrator access</p><h1 className="mt-1 text-3xl font-bold text-slate-900">Call Recordings</h1><p className="mt-2 text-slate-500">Employee roles cannot access recording metadata or playback APIs.</p></div>
          {isSuperAdmin && <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"><option value="">All branches</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}</select>}
        </div>
        {error && <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2"><AudioLines className="h-5 w-5 text-indigo-600" /><h2 className="font-bold text-slate-900">Completed call recordings</h2></div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><tr><th className="py-3">Call / employee</th><th className="py-3">Branch</th><th className="py-3">Recorded</th><th className="py-3">Duration</th><th className="py-3">Storage</th><th className="py-3 text-right">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {calls.map((call) => {
                  const recording = recordingByCall.get(String(call._id));
                  return <tr key={call._id}>
                    <td className="py-4"><p className="font-semibold text-slate-800">{call.leadId?.customerName || call.phone}</p><p className="mt-1 text-xs text-slate-500">{call.employeeId?.name || "—"} · {call.direction}</p></td>
                    <td className="py-4 text-slate-600">{call.branchId?.name || "—"}</td>
                    <td className="py-4 text-slate-600">{recording ? new Date(recording.recordedAt).toLocaleString() : "No metadata"}</td>
                    <td className="py-4 text-slate-600">{recording ? `${recording.durationSeconds}s` : `${call.durationSeconds || 0}s`}</td>
                    <td className="py-4">{recording ? <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${recording.isSample ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{recording.isSample ? "Sample metadata" : recording.hasAudio ? "Private audio stored" : "Metadata only"}</span> : <span className="text-xs text-slate-400">Not recorded</span>}</td>
                    <td className="py-4"><div className="flex justify-end gap-2">
                      {recording?.hasAudio && <button onClick={() => playRecording(recording)} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white"><Download className="h-3.5 w-3.5" /> Play</button>}
                      {!recording && <><label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"><Upload className="h-3.5 w-3.5" />Upload audio<input type="file" accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*" onChange={(event) => uploadAudio(call._id, event)} className="hidden" /></label><button disabled={busyId === call._id} onClick={() => addSample(call._id)} className="rounded-lg border border-amber-200 px-3 py-2 text-xs font-bold text-amber-700 disabled:opacity-50"><FileAudio className="mr-1 inline h-3.5 w-3.5" />Sample</button></>}
                    </div></td>
                  </tr>;
                })}
                {!calls.length && <tr><td colSpan="6" className="py-12 text-center text-slate-500">No completed calls.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
