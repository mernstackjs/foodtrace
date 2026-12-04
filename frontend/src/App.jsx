import { useState } from "react";
import { Routes, Route, Link, Navigate } from "react-router"
import LoginPage from "./pages/LoginPage";
import ProtectedRoute from "./components/ProtectedRoute";
import Dashboard from "./pages/Dashboard";
import { useAuth } from "./context/AuthContext.jsx";
import CustomerProductPage from "./pages/CustomerProductPage.jsx";
function HomePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20
                     text-center">
      <h1 className="text-4xl font-bold text-emerald-700">
        FoodTrace
      </h1>

      <p className="mt-4 text-slate-600">
        Blockchain Food Supply Chain Traceability
      </p>

      <Link
        to="/login"
        className="mt-8 inline-block rounded-xl
                   bg-emerald-700 px-6 py-3
                   font-semibold text-white
                   hover:bg-emerald-800"
      >
        Sign In
      </Link>
    </main>
  );
}

export default function App() {
  const { isAuthenticated } = useAuth();


  const ALL_ROLES = [
    "Admin",
    "Producer",
    "Processor",
    "QualityInspector",
    "ColdStorage",
    "Transporter",
    "Retailer",
  ];


  return (
    <>
      <header className="border-b bg-white">
        <nav className="mx-auto flex max-w-6xl
                        items-center justify-between px-6 py-5">
          <Link
            to="/"
            className="text-xl font-bold text-emerald-700"
          >
            FoodTrace
          </Link>

          <Link
            to={isAuthenticated ? "/dashboard" : "/login"}
            className="font-medium text-emerald-700"
          >
            {isAuthenticated ? "Dashboard" : "Sign In"}
          </Link>
        </nav>
      </header>
      <Routes>

        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={ALL_ROLES}>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/product/:batchId"
          element={<CustomerProductPage />}
        />

        <Route
          path="/access-denied"
          element={
            <main className="p-10 text-center">
              <h1 className="text-3xl font-bold">
                Access Denied
              </h1>
            </main>
          }
        />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </>

  );
}