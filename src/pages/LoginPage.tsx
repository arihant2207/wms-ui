import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { ROLE_DEFAULT_ROUTE, useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const { user, isAuthenticated, isLoading, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isLoading) {
    return (
      <div className="status-banner" role="status" aria-live="polite">
        Loading session...
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={ROLE_DEFAULT_ROUTE[user.role]} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      const nextFields: Record<string, string[]> = {};
      if (!trimmedUsername) {
        nextFields.username = ["Username is required."];
      }
      if (!password) {
        nextFields.password = ["Password is required."];
      }
      setFieldErrors(nextFields);
      setFormError("Please enter your username and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const loggedInUser = await login(trimmedUsername, password);
      navigate(ROLE_DEFAULT_ROUTE[loggedInUser.role], { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 429) {
          setFormError(
            "Too many login attempts. Please wait a minute and try again.",
          );
          setFieldErrors({});
        } else {
          setFormError(error.message);
          setFieldErrors(error.fields);
        }
      } else {
        setFormError("Unable to sign in. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const usernameError = fieldErrors.username?.[0];
  const passwordError = fieldErrors.password?.[0];

  return (
    <div className="auth-page">
      <main className="card auth-card">
        <h1 className="card-title">Warehouse Management System</h1>
        <p className="card-subtitle">Sign in to continue</p>

        {formError && (
          <div className="alert-error" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              className="form-input"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(usernameError)}
              aria-describedby={usernameError ? "username-error" : undefined}
              required
            />
            {usernameError && (
              <p id="username-error" className="field-error" role="alert">
                {usernameError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="form-input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? "password-error" : undefined}
              required
            />
            {passwordError && (
              <p id="password-error" className="field-error" role="alert">
                {passwordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </main>
    </div>
  );
}

