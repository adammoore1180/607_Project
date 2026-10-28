import { WeatherProvider } from './WeatherContext.jsx';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Shelters from './pages/Shelters.jsx';
import Warnings from './pages/Warnings.jsx';
import Locations from './pages/Locations.jsx';
import Profile from './pages/Profile.jsx';
import AlertHistory from './pages/AlertHistory.jsx';
import Login from './pages/Login.jsx';

// Each <Route> maps a URL to a component. Routes nested inside the Layout route
// are rendered where Layout puts its <Outlet />.
export default function App() {
  return (
    <WeatherProvider><Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/shelters" element={<Shelters />} />
        <Route path="/warnings" element={<Warnings />} />
        <Route path="/locations" element={<Locations />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/history" element={<AlertHistory />} />
      </Route>
    </Routes></WeatherProvider>
  );
}
