import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { TOKEN_KEY } from '../api.js';

// Wraps routes that need a logged-in user.
// No token: redirect to /login. Token present: render the child route via <Outlet />.
export default function ProtectedRoute() {
  const location = useLocation();
  const loggedIn = Boolean(localStorage.getItem(TOKEN_KEY));

  if (!loggedIn) {
    // `replace` stops the Back button from returning to the page they were bounced from.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <Outlet />;
}