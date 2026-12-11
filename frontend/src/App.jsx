import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const BranchManagement = lazy(() => import("./pages/BranchManagement"));
const EmployeeManagement = lazy(() => import("./pages/EmployeeManagement"));
const TeamManagement = lazy(() => import("./pages/TeamManagement"));
const LeadManagement = lazy(() => import("./pages/LeadManagement"));
const CustomerDatabase = lazy(() => import("./pages/CustomerDatabase"));
const CallingInterface = lazy(() => import("./pages/CallingInterface"));
const FollowUpManagement = lazy(() => import("./pages/FollowUpManagement"));
const Reports = lazy(() => import("./pages/Reports"));
const CallMonitoring = lazy(() => import("./pages/CallMonitoring"));
const CallRecordings = lazy(() => import("./pages/CallRecordings"));
const TelephonySettings = lazy(() => import("./pages/TelephonySettings"));

function PageLoading() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-sm font-medium text-slate-500">
      Loading workspace...
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN", "BRANCH_ADMIN"]} />}>
                  <Route path="/branches" element={<BranchManagement />} />
                  <Route path="/employees" element={<EmployeeManagement />} />
                </Route>
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"]} />}>
                  <Route path="/teams" element={<TeamManagement />} />
                </Route>
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"]} />}>
                  <Route path="/leads" element={<LeadManagement />} />
                  <Route path="/customers" element={<CustomerDatabase />} />
                  <Route path="/calling" element={<CallingInterface />} />
                  <Route path="/follow-ups" element={<FollowUpManagement />} />
                  <Route path="/reports" element={<Reports />} />
                </Route>
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"]} />}>
                  <Route path="/monitoring" element={<CallMonitoring />} />
                </Route>
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN", "BRANCH_ADMIN"]} />}>
                  <Route path="/recordings" element={<CallRecordings />} />
                </Route>
                <Route element={<ProtectedRoute roles={["SUPER_ADMIN"]} />}>
                  <Route path="/settings/telephony" element={<TelephonySettings />} />
                </Route>
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
