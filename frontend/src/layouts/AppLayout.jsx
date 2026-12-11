import { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Activity, Bell, Building2, CalendarClock, ChevronDown, Headphones, LayoutDashboard,
  Menu, Phone, PhoneCall, Settings, Users, UsersRound, X
} from "lucide-react";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

const navigation = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Branches", to: "/branches", icon: Building2, roles: ["SUPER_ADMIN", "BRANCH_ADMIN"] },
  { label: "Employees", to: "/employees", icon: Users, roles: ["SUPER_ADMIN", "BRANCH_ADMIN"] },
  { label: "Teams", to: "/teams", icon: UsersRound, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"] },
  { label: "Leads", to: "/leads", icon: Activity, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Customers", to: "/customers", icon: UsersRound, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Calling", to: "/calling", icon: Phone, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Call Monitoring", to: "/monitoring", icon: PhoneCall, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"] },
  { label: "Follow-ups", to: "/follow-ups", icon: CalendarClock, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Reports", to: "/reports", icon: Activity, roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"] },
  { label: "Recordings", to: "/recordings", icon: Headphones, roles: ["SUPER_ADMIN", "BRANCH_ADMIN"] },
  { label: "Telephony settings", to: "/settings/telephony", icon: Settings, roles: ["SUPER_ADMIN"] }
];

const roleLabels = {
  SUPER_ADMIN: "Super Admin",
  BRANCH_ADMIN: "Branch Admin",
  TEAM_LEADER: "Team Leader",
  EMPLOYEE: "Employee"
};

function NotificationMenu() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);

  const loadNotifications = async () => {
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (error) {
      console.error("Could not load notifications:", error.response?.data?.message || error.message);
    }
  };

  useEffect(() => {
    loadNotifications();
    const token = localStorage.getItem("myconnect_token");
    if (!token) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", { auth: { token } });
    socket.on("notification", (notification) => {
      setNotifications((current) => [
        { ...notification, _id: notification.id, readAt: null },
        ...current.filter((item) => String(item._id) !== String(notification.id))
      ].slice(0, 50));
      setUnreadCount((current) => current + 1);
    });
    socket.on("connect_error", (error) => console.error("Notification socket connection failed:", error.message));
    return () => socket.disconnect();
  }, []);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((current) => current.map((item) => String(item._id) === String(id) ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (error) {
      console.error("Could not mark notification as read:", error.response?.data?.message || error.message);
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch (error) {
      console.error("Could not mark notifications as read:", error.response?.data?.message || error.message);
    }
  };

  return (
    <div className="relative">
      <button onClick={() => setOpen((value) => !value)} className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-[70] w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 p-4">
            <div><p className="font-bold text-slate-900">Notifications</p><p className="text-xs text-slate-500">{unreadCount} unread</p></div>
            <button onClick={markAllRead} disabled={!unreadCount} className="text-xs font-bold text-indigo-600 disabled:text-slate-300">Mark all read</button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.map((item) => (
              <button key={item._id} onClick={() => item.readAt ? null : markRead(item._id)} className={`block w-full border-b border-slate-50 p-4 text-left hover:bg-slate-50 ${item.readAt ? "opacity-65" : ""}`}>
                <span className="flex items-start gap-3"><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-slate-200" : "bg-indigo-600"}`} /><span><span className="block text-sm font-medium text-slate-800">{item.message}</span><span className="mt-1 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</span></span></span>
              </button>
            ))}
            {!notifications.length && <p className="p-8 text-center text-sm text-slate-500">You’re all caught up.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navItems = useMemo(() => navigation.filter((item) => item.roles.includes(user.role)), [user.role]);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-950 text-white transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <Link to="/" className="leading-tight"><span className="block text-sm font-black tracking-[0.22em] text-white">MY CONNECT</span><span className="mt-1 block text-[10px] tracking-wide text-slate-400">Connect. Communicate. Convert.</span></Link>
          <button onClick={() => setMobileOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 lg:hidden" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-4 pt-5">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="mt-1 text-xs text-slate-400">{roleLabels[user.role]}</p>
          </div>
        </div>
        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3 pb-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
            return <Link key={item.to} to={item.to} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? "bg-indigo-600 text-white shadow-lg shadow-indigo-950/30" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><Icon className="h-4 w-4" />{item.label}</Link>;
          })}
        </nav>
        <button onClick={logout} className="m-4 rounded-xl border border-white/10 px-3 py-2.5 text-left text-sm font-semibold text-slate-300 hover:bg-white/5">Sign out</button>
      </aside>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 lg:hidden" aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
            <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Workspace</p><p className="text-sm font-bold text-slate-800">{roleLabels[user.role]}</p></div>
          </div>
          <div className="flex items-center gap-3"><NotificationMenu /><div className="hidden text-right sm:block"><p className="text-sm font-semibold text-slate-800">{user.name}</p><p className="text-xs text-slate-500">{user.email}</p></div><button onClick={logout} className="rounded-lg px-2 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 sm:hidden">Exit</button></div>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
