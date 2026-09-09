import React from "react";
import { Navigate, Outlet } from "react-router-dom";

export default function ProtectedRoute({ user, checkingSession }) {
  if (checkingSession) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#F3EEE3] text-sm text-[#8A897E]">
        Loading...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}