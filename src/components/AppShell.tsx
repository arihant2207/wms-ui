import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { isRouteAllowedForRole, useAuth } from "../auth/AuthContext";

interface NavItem {
  to: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/operations", label: "Operations" },
  { to: "/shuttle", label: "Shuttle" },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/admin/users", label: "Users" },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  const allowedNavItems = NAV_ITEMS.filter((item) =>
    isRouteAllowedForRole(user.role, item.to),
  );

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="app-header-inner">
          <span className="brand">WMS</span>

          <nav className="main-nav" aria-label="Primary navigation">
            {allowedNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  isActive ? "nav-link active" : "nav-link"
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="user-controls">
            <span className="username">{user.username}</span>
            <span className={`role-badge role-badge--${user.role}`}>
              {user.role}
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleLogout}
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

