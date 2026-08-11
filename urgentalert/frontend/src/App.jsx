import React from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import Home from './pages/Home.jsx';
import RequestForm from './pages/RequestForm.jsx';
import TrackRequest from './pages/TrackRequest.jsx';
import DonorDashboard from './pages/DonorDashboard.jsx';
import DonorRegister from './pages/DonorRegister.jsx';
import MyRequests from './pages/MyRequests.jsx';

export default function App() {
  const location = useLocation();
  const isTrackPage = location.pathname.startsWith('/track');

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-line bg-white">
        <div className="max-w-3xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link to="/" className="font-display font-bold text-lg tracking-tight text-ink">
            Urgent<span className="text-alert">Alert</span>
          </Link>
          {!isTrackPage && (
            <nav className="flex gap-5 text-sm font-medium text-mute">
              <Link to="/request" className="hover:text-alert transition-colors">Request Blood</Link>
              <Link to="/donor/register" className="hover:text-signal transition-colors">Become a Donor</Link>
              <Link to="/donor" className="hover:text-ink transition-colors">Donor Dashboard</Link>
              <Link to="/my-requests" className="hover:text-ink transition-colors">My Requests</Link>
            </nav>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/request" element={<RequestForm />} />
          <Route path="/track/:id" element={<TrackRequest />} />
          <Route path="/donor" element={<DonorDashboard />} />
          <Route path="/donor/register" element={<DonorRegister />} />
          <Route path="/my-requests" element={<MyRequests />} />
        </Routes>
      </main>

      <footer className="text-center text-xs text-mute py-6">
        UrgentAlert &middot; Matching donors by blood group, distance and availability &mdash; not by luck.
      </footer>
    </div>
  );
}
