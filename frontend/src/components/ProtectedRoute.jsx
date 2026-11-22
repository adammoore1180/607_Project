import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function ProtectedRoute({ status }) {
  const location = useLocation();

  if (status === 'checking') return <p role="status">Checking sign-in…</p>;
  if (status === 'unavailable') {
    return <p role="alert">Couldn’t verify your sign-in. Refresh the page to try again.</p>;
  }
  if (status !== 'signed-in') {
    // `replace` stops the Back button from returning to the page they were bounced from.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <Outlet />;
}