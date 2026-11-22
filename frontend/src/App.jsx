import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Shelters from './pages/Shelters.jsx';
import Warnings from './pages/Warnings.jsx';
import Locations from './pages/Locations.jsx';
import Profile from './pages/Profile.jsx';
import AlertHistory from './pages/AlertHistory.jsx';
import Login from './pages/Login.jsx';
import { getMe, SESSION_ENDED_EVENT, TOKEN_KEY } from './api.js';

export default function App() {
  const [session, setSession] = useState(() => ({
    status: localStorage.getItem(TOKEN_KEY) ? 'checking' : 'guest',
  }));

  useEffect(() => {
    const controller = new AbortController();
    function handleSessionEnded() {
      controller.abort();
      setSession({ status: 'guest' });
    }
    window.addEventListener(SESSION_ENDED_EVENT, handleSessionEnded);

    if (localStorage.getItem(TOKEN_KEY)) {
      getMe({ signal: controller.signal })
        .then(user => {
          if (!controller.signal.aborted) setSession({ status: 'signed-in', user });
        })
        .catch(() => {
          // Keep the token if the server could not verify it due to a temporary error.
          if (!controller.signal.aborted) setSession({ status: 'unavailable' });
        });
    }

    return () => {
      controller.abort();
      window.removeEventListener(SESSION_ENDED_EVENT, handleSessionEnded);
    };
  }, []);

  function signIn(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    setSession({ status: 'signed-in', user });
  }

  return (
    <Routes>
      {/* Public: anyone can see these */}
      <Route path="/login" element={<Login session={session} onSignIn={signIn} />} />

      {/* Private: the guard runs first, then the Layout, then the page */}
        <Route element={<Layout session={session} />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/shelters" element={<Shelters />} />
          <Route path="/warnings" element={<Warnings />} />
          <Route path="/locations" element={<Locations />} />
          <Route element={<ProtectedRoute status={session.status} />}>
            {/* First-time setup shares the protected form used for later edits. */}
            <Route path="/complete-profile" element={<Navigate to="/profile" replace />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
          <Route path="/history" element={<AlertHistory />} />
        </Route>

      {/* Anything unknown goes to "/", which redirects to /login if logged out */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}