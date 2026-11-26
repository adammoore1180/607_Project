import { Navigate, Outlet, useLocation } from 'react-router-dom';

export default function ProtectedRoute({ status }) {
  const location = useLocation();

  // Wait for session verification before sending a user to login.
  if (status === 'checking') return <p role="status">Checking sign-in…</p>;
  if (status === 'unavailable') {
    return <p role="alert">Couldn’t verify your sign-in. Refresh the page to try again.</p>;
  }
  if (status !== 'signed-in') {
    // Remember the requested page so Login can return the user there after sign-in.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <Outlet />;
}