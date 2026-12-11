import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import { LockKeyhole, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm();

  if (user) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values) => {
    setServerError("");
    try {
      await login(values.email.trim().toLowerCase(), values.password);
      navigate("/", { replace: true });
    } catch (error) {
      setServerError(
        error.response?.data?.message ||
        (error.code === "ERR_NETWORK"
          ? "Cannot reach the server. Make sure the backend is running on port 5000."
          : "Unable to sign in")
      );
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10">
      <section className="grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-2xl md:grid-cols-[1.05fr_0.95fr]">
        <div className="hidden min-h-[620px] flex-col justify-between bg-navy p-12 text-white md:flex">
          <div>
            <p className="text-sm font-bold tracking-[0.28em] text-indigo-300">MY CONNECT</p>
            <h1 className="mt-5 max-w-md text-5xl font-bold leading-tight">One workspace. Every conversation.</h1>
          </div>
          <p className="text-lg text-slate-300">Connect. Communicate. Convert.</p>
        </div>

        <div className="flex items-center p-8 sm:p-12">
          <form className="w-full" onSubmit={handleSubmit(onSubmit)}>
            <div className="mb-8">
              <p className="text-sm font-bold text-indigo-600 md:hidden">MY CONNECT</p>
              <h2 className="mt-2 text-3xl font-bold text-slate-900">Welcome back</h2>
              <p className="mt-2 text-slate-500">Sign in to your enterprise workspace.</p>
            </div>

            {serverError && (
              <div className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                {serverError}
              </div>
            )}

            <label className="block text-sm font-semibold text-slate-700">Email address</label>
            <div className="relative mt-2">
              <Mail className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
              <input
                type="email"
                autoComplete="email"
                className="h-12 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                placeholder="you@company.com"
                {...register("email", { required: "Email is required" })}
              />
            </div>
            {errors.email && <p className="mt-2 text-sm text-red-600">{errors.email.message}</p>}

            <label className="mt-5 block text-sm font-semibold text-slate-700">Password</label>
            <div className="relative mt-2">
              <LockKeyhole className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
              <input
                type="password"
                autoComplete="current-password"
                className="h-12 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
                placeholder="Enter your password"
                {...register("password", { required: "Password is required", minLength: { value: 8, message: "Minimum 8 characters" } })}
              />
            </div>
            {errors.password && <p className="mt-2 text-sm text-red-600">{errors.password.message}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              onClick={() => setServerError("")}
              className="mt-7 h-12 w-full rounded-xl bg-indigo-600 font-bold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>

            <p className="mt-6 text-center text-sm text-slate-500">
              Need an account?{" "}
              <Link to="/register" className="font-bold text-indigo-600 hover:text-indigo-700">Register</Link>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
