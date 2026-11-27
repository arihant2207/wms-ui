import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api/client";
import {
  createUser,
  getUsers,
  resetUserPassword,
  updateUser,
} from "../api/users";
import type { AssignableRole, ManagedUser } from "../types/users";

const MIN_PASSWORD_LEN = 12;
const MAX_PASSWORD_LEN = 128;

function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LEN) {
    return `Password must be at least ${MIN_PASSWORD_LEN} characters long.`;
  }
  if (password.length > MAX_PASSWORD_LEN) {
    return `Password must be at most ${MAX_PASSWORD_LEN} characters long.`;
  }
  if (password !== password.trim()) {
    return "Password must not start or end with spaces.";
  }
  return null;
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingUserId, setPendingUserId] = useState<number | null>(null);

  // Create user form state
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<AssignableRole>("technician");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string[]>
  >({});
  const [isCreating, setIsCreating] = useState(false);

  // Per-user role draft, deactivate confirmation, and reset password state
  const [roleDrafts, setRoleDrafts] = useState<Record<number, AssignableRole>>(
    {},
  );
  const [confirmDeactivateUser, setConfirmDeactivateUser] =
    useState<ManagedUser | null>(null);
  const [resetTargetUser, setResetTargetUser] = useState<ManagedUser | null>(
    null,
  );
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await getUsers();
      setUsers(data);
      const drafts: Record<number, AssignableRole> = {};
      for (const u of data) {
        if (u.role === "auditor" || u.role === "technician") {
          drafts[u.id] = u.role;
        }
      }
      setRoleDrafts(drafts);
    } catch (error) {
      setLoadError(
        error instanceof ApiError
          ? error.message
          : "Unable to load users list.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setCreateFieldErrors({});
    setActionSuccess(null);

    const trimmedUsername = newUsername.trim();
    const errors: Record<string, string[]> = {};
    if (!trimmedUsername) {
      errors.username = ["Username is required."];
    } else if (trimmedUsername.length > 150) {
      errors.username = ["Username must be at most 150 characters."];
    }

    const pwError = validatePassword(newPassword);
    if (pwError) {
      errors.password = [pwError];
    }

    if (Object.keys(errors).length > 0) {
      setCreateFieldErrors(errors);
      setCreateError("Please fix the highlighted fields.");
      return;
    }

    setIsCreating(true);
    try {
      const created = await createUser({
        username: trimmedUsername,
        password: newPassword,
        role: newRole,
      });
      setNewUsername("");
      setNewPassword("");
      setNewRole("technician");
      setActionSuccess(`Created user ${created.username} (${created.role}).`);
      await fetchUsers();
    } catch (error) {
      if (error instanceof ApiError) {
        setCreateError(error.message);
        setCreateFieldErrors(error.fields);
      } else {
        setCreateError("Network error while creating user.");
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleRoleUpdate = async (user: ManagedUser) => {
    const nextRole = roleDrafts[user.id];
    if (!nextRole || nextRole === user.role) {
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setPendingUserId(user.id);
    try {
      const updated = await updateUser(user.id, { role: nextRole });
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setActionSuccess(`Updated ${updated.username}'s role to ${updated.role}.`);
    } catch (error) {
      setActionError(
        error instanceof ApiError
          ? error.message
          : "Unable to update user role.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleToggleActive = async (user: ManagedUser, nextActive: boolean) => {
    setActionError(null);
    setActionSuccess(null);
    setPendingUserId(user.id);
    try {
      const updated = await updateUser(user.id, { is_active: nextActive });
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setConfirmDeactivateUser(null);
      setActionSuccess(
        `${updated.username} is now ${updated.is_active ? "active" : "inactive"}.`,
      );
    } catch (error) {
      setConfirmDeactivateUser(null);
      setActionError(
        error instanceof ApiError
          ? error.message
          : "Unable to update user status.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const handleResetPasswordSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!resetTargetUser) return;

    setResetError(null);
    setActionError(null);
    setActionSuccess(null);

    const pwError = validatePassword(resetPasswordValue);
    if (pwError) {
      setResetError(pwError);
      return;
    }

    const target = resetTargetUser;
    const passwordToSubmit = resetPasswordValue;
    setResetPasswordValue("");
    setPendingUserId(target.id);

    try {
      await resetUserPassword(target.id, passwordToSubmit);
      setResetTargetUser(null);
      setActionSuccess(`Password reset for ${target.username}.`);
    } catch (error) {
      setResetError(
        error instanceof ApiError
          ? error.message
          : "Unable to reset password.",
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const usernameError = createFieldErrors.username?.[0];
  const passwordError = createFieldErrors.password?.[0];
  const roleError = createFieldErrors.role?.[0];

  return (
    <div className="admin-users-page">
      <h1 className="page-title">User Administration</h1>

      {actionSuccess && (
        <div className="alert-success" role="status" aria-live="polite">
          <span>{actionSuccess}</span>
          <button
            type="button"
            className="btn-dismiss"
            aria-label="Dismiss notification"
            onClick={() => setActionSuccess(null)}
          >
            ×
          </button>
        </div>
      )}

      {actionError && (
        <div className="alert-error" role="alert">
          {actionError}
        </div>
      )}

      {/* Create User Card */}
      <section className="card" aria-labelledby="create-user-heading">
        <h2 id="create-user-heading" className="section-title">
          Create User
        </h2>
        <p className="muted-text">
          Create an auditor or technician account. Passwords must be 12–128
          characters with no leading or trailing spaces.
        </p>

        {createError && (
          <div className="alert-error" role="alert" style={{ marginTop: "1rem" }}>
            {createError}
          </div>
        )}

        <form
          className="create-user-form"
          onSubmit={handleCreateSubmit}
          noValidate
        >
          <div className="form-group">
            <label className="form-label" htmlFor="create-username">
              Username
            </label>
            <input
              id="create-username"
              name="username"
              type="text"
              className="form-input"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              disabled={isCreating}
              aria-invalid={Boolean(usernameError)}
              aria-describedby={
                usernameError ? "create-username-error" : undefined
              }
            />
            {usernameError && (
              <p id="create-username-error" className="field-error" role="alert">
                {usernameError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="create-password">
              Password
            </label>
            <input
              id="create-password"
              name="password"
              type="password"
              className="form-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={isCreating}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={
                passwordError ? "create-password-error" : undefined
              }
            />
            {passwordError && (
              <p id="create-password-error" className="field-error" role="alert">
                {passwordError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="create-role">
              Role
            </label>
            <select
              id="create-role"
              name="role"
              className="form-input"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AssignableRole)}
              disabled={isCreating}
              aria-invalid={Boolean(roleError)}
              aria-describedby={roleError ? "create-role-error" : undefined}
            >
              <option value="technician">Technician</option>
              <option value="auditor">Auditor</option>
            </select>
            {roleError && (
              <p id="create-role-error" className="field-error" role="alert">
                {roleError}
              </p>
            )}
          </div>

          <div className="create-user-submit">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isCreating}
            >
              {isCreating ? "Creating..." : "Create user"}
            </button>
          </div>
        </form>
      </section>

      {/* Users List Card */}
      <section className="card" aria-labelledby="users-list-heading">
        <h2 id="users-list-heading" className="section-title">
          Warehouse Users
        </h2>

        {isLoading && users.length === 0 ? (
          <p className="muted-text" role="status">
            Loading users...
          </p>
        ) : loadError && users.length === 0 ? (
          <div style={{ marginTop: "0.75rem" }}>
            <div className="alert-error" role="alert">
              {loadError}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void fetchUsers()}
            >
              Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <p className="muted-text">No users found.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isBusy = pendingUserId === user.id;
                  const isAdminAccount = user.role === "admin";
                  const draftRole = roleDrafts[user.id] ?? "technician";

                  return (
                    <tr key={user.id}>
                      <td>
                        <strong>{user.username}</strong>
                      </td>
                      <td>
                        <span className={`role-badge role-badge--${user.role}`}>
                          {user.role}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            user.is_active
                              ? "status-pill--active"
                              : "status-pill--inactive"
                          }`}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="user-actions">
                          {!isAdminAccount && (
                            <div className="role-change-group">
                              <select
                                aria-label={`Role for ${user.username}`}
                                className="form-input form-input--compact"
                                value={draftRole}
                                disabled={isBusy}
                                onChange={(e) =>
                                  setRoleDrafts((prev) => ({
                                    ...prev,
                                    [user.id]: e.target.value as AssignableRole,
                                  }))
                                }
                              >
                                <option value="technician">technician</option>
                                <option value="auditor">auditor</option>
                              </select>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={isBusy || draftRole === user.role}
                                onClick={() => void handleRoleUpdate(user)}
                              >
                                Save role
                              </button>
                            </div>
                          )}

                          {user.is_active ? (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={isBusy}
                              onClick={() => {
                                setActionError(null);
                                setConfirmDeactivateUser(user);
                              }}
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={isBusy}
                              onClick={() =>
                                void handleToggleActive(user, true)
                              }
                            >
                              Reactivate
                            </button>
                          )}

                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={isBusy}
                            onClick={() => {
                              setResetTargetUser(user);
                              setResetPasswordValue("");
                              setResetError(null);
                            }}
                          >
                            Reset password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {confirmDeactivateUser && (
          <div
            className="confirm-dialog"
            role="dialog"
            aria-labelledby="deactivate-confirm-title"
            style={{ marginTop: "1rem" }}
          >
            <p id="deactivate-confirm-title" className="confirm-text">
              Deactivate user{" "}
              <strong>{confirmDeactivateUser.username}</strong>? They will no
              longer be able to sign in.
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={pendingUserId === confirmDeactivateUser.id}
                onClick={() =>
                  void handleToggleActive(confirmDeactivateUser, false)
                }
              >
                {pendingUserId === confirmDeactivateUser.id
                  ? "Deactivating..."
                  : "Confirm deactivate"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pendingUserId === confirmDeactivateUser.id}
                onClick={() => setConfirmDeactivateUser(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {resetTargetUser && (
          <form
            className="reset-password-dialog"
            role="dialog"
            aria-labelledby="reset-password-title"
            onSubmit={handleResetPasswordSubmit}
            noValidate
          >
            <h3 id="reset-password-title" className="section-title">
              Reset password for {resetTargetUser.username}
            </h3>

            {resetError && (
              <div className="alert-error" role="alert" style={{ marginTop: "0.75rem" }}>
                {resetError}
              </div>
            )}

            <div className="form-group" style={{ marginTop: "0.75rem" }}>
              <label className="form-label" htmlFor="reset-password-input">
                New password
              </label>
              <input
                id="reset-password-input"
                type="password"
                className="form-input"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                disabled={pendingUserId === resetTargetUser.id}
              />
            </div>

            <div className="confirm-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={pendingUserId === resetTargetUser.id}
              >
                {pendingUserId === resetTargetUser.id
                  ? "Resetting..."
                  : "Confirm password reset"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pendingUserId === resetTargetUser.id}
                onClick={() => {
                  setResetTargetUser(null);
                  setResetPasswordValue("");
                  setResetError(null);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
