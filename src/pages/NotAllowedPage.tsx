import { Link } from "react-router-dom";
import { ROLE_DEFAULT_ROUTE, useAuth } from "../auth/AuthContext";

export function NotAllowedPage() {
  const { user } = useAuth();
  const homeRoute = user ? ROLE_DEFAULT_ROUTE[user.role] : "/login";

  return (
    <section className="card" aria-labelledby="not-allowed-heading">
      <h1 id="not-allowed-heading" className="card-title">
        Not allowed
      </h1>
      <p className="card-subtitle">
        You do not have permission to view this page with your current role.
      </p>
      <Link to={homeRoute} className="btn btn-secondary btn-link">
        Go to your allowed home page
      </Link>
    </section>
  );
}

