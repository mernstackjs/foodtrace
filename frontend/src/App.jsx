import { useState } from "react";
import { Routes, Route, Link } from "react-router"
import LoginPage from "../pages/LoginPage";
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
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
    </Routes>
  );
}