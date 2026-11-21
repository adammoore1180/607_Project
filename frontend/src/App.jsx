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
import Messages from './pages/Messages.jsx';
// import CompleteProfile from './pages/CompleteProfile.jsx';  // add when you build it

export default function App() {
  return (
    <Routes>
      {/* Public: anyone can see these */}
      <Route path="/login" element={<Login />} />

      {/* Needs a token, but no sidebar. Uncomment when the page exists. */}
      {/* <Route element={<ProtectedRoute />}>
        <Route path="/complete-profile" element={<CompleteProfile />} />
      </Route> */}

      {/* Private: the guard runs first, then the Layout, then the page */}
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/shelters" element={<Shelters />} />
          <Route path="/warnings" element={<Warnings />} />
          <Route path="/locations" element={<Locations />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/profile" element={<Profile />} />
            <Route path="/messages" element={<Messages />} />
          </Route>
          <Route path="/history" element={<AlertHistory />} />
        </Route>

      {/* Anything unknown goes to "/", which redirects to /login if logged out */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}