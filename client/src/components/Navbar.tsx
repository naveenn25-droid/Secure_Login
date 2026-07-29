import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, User as UserIcon, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-2.5 group">
          <div className="p-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 group-hover:border-indigo-500/60 transition">
            <ShieldCheck className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <span className="font-bold text-lg text-white tracking-wide">Secure<span className="text-indigo-400">Auth</span></span>
            <span className="block text-[10px] text-slate-400 uppercase tracking-wider font-semibold">OWASP Hardened</span>
          </div>
        </Link>

        <div className="flex items-center space-x-4">
          {user ? (
            <div className="flex items-center space-x-4">
              {!user.emailVerified && (
                <div className="hidden sm:flex items-center space-x-1.5 px-3 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs rounded-full">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Email Unverified</span>
                </div>
              )}
              <div className="flex items-center space-x-2 px-3 py-1.5 bg-slate-900 rounded-lg border border-slate-800 text-sm">
                <UserIcon className="w-4 h-4 text-indigo-400" />
                <span className="font-medium text-slate-200">{user.username}</span>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-800 text-sm transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-3 text-sm">
              <Link
                to="/login"
                className="px-4 py-2 text-slate-300 hover:text-white font-medium transition"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg shadow-lg shadow-indigo-600/20 transition"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
