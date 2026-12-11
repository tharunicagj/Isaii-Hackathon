import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { LockKeyhole, Mail, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";

export default function Register() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm();

  if (user) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values) => {
    setServerError("");
    try {
      const { data } = await api.post("/auth/register", values);
      localStorage.setItem("myconnect_token", data.token);
      localStorage.setItem("myconnect_user", JSON.stringify(data.user));
      window.location.assign("/");
    } catch (error) {
      setServerError(error.response?.data?.message || "Unable to create account");
    }
  };

  const password = watch("password");

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10">
      <section className="w-full max-w-lg rounded-[28px] bg-white p-8 shadow-2xl sm:p-12">
        <p className="text-sm font-bold tracking-[0.24em] text-indigo-600">MY CONNECT</p>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">Create your account</h1>
        <p className="mt-2 text-slate-500">Register as an employee account.</p>

        {serverError && (
          <div className="mt-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {serverError}
          </div>
        )}

        <form className="mt-7" onSubmit={handleSubmit(onSubmit)}>
          <label className="block text-sm font-semibold text-slate-700">Full name</label>
          <div className="relative mt-2">
            <UserRound className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              autoComplete="name"
              className="h-12 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              placeholder="Your full name"
              {...register("name", { required: "Full name is required", minLength: { value: 2, message: "Minimum 2 characters" } })}
            />
          </div>
          {errors.name && <p className="mt-2 text-sm text-red-600">{errors.name.message}</p>}

          <label className="mt-5 block text-sm font-semibold text-slate-700">Email address</label>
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
              autoComplete="new-password"
              className="h-12 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              placeholder="Minimum 8 characters"
              {...register("password", { required: "Password is required", minLength: { value: 8, message: "Minimum 8 characters" } })}
            />
          </div>
          {errors.password && <p className="mt-2 text-sm text-red-600">{errors.password.message}</p>}

          <label className="mt-5 block text-sm font-semibold text-slate-700">Confirm password</label>
          <div className="relative mt-2">
            <LockKeyhole className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
            <input
              type="password"
              autoComplete="new-password"
              className="h-12 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
              placeholder="Repeat your password"
              {...register("confirmPassword", {
                required: "Please confirm your password",
                validate: (value) => value === password || "Passwords do not match"
              })}
            />
          </div>
          {errors.confirmPassword && <p className="mt-2 text-sm text-red-600">{errors.confirmPassword.message}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-7 h-12 w-full rounded-xl bg-indigo-600 font-bold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{" "}
          <Link to="/login" className="font-bold text-indigo-600 hover:text-indigo-700">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
