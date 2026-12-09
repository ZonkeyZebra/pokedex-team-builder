import { useState, type FormEvent } from "react";
import DismissibleNotice from "../components/DismissibleNotice";
import { useAuth } from "../lib/auth";
import { THEMES, useTheme } from "../lib/theme";

export default function SettingsPage() {
  const { deleteAccount } = useAuth();
  const { theme, setTheme, storageError } = useTheme();
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation !== "DELETE") {
      setDeleteError('Type "DELETE" to confirm account deletion.');
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Could not delete your account.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="page settings-page">
      <header className="settings-heading">
        <h1>Settings</h1>
      </header>

      <section aria-labelledby="theme-heading" className="settings-section">
        <div className="settings-section-heading">
          <div>
            <h2 id="theme-heading">Appearance</h2>
            <p className="muted">Choose a color theme for the whole website.</p>
          </div>
          <span className="settings-current-theme">{THEMES.find((item) => item.id === theme)?.name}</span>
        </div>
        <fieldset className="theme-options">
          <legend className="visually-hidden">Website color theme</legend>
          {THEMES.map((option) => (
            <label
              className={`theme-option${theme === option.id ? " selected" : ""}`}
              key={option.id}
            >
              <input
                checked={theme === option.id}
                name="theme"
                onChange={() => setTheme(option.id)}
                type="radio"
                value={option.id}
              />
              <span aria-hidden="true" className={`theme-preview ${option.id}`}>
                <span />
                <i />
                <b />
              </span>
              <span className="theme-option-copy">
                <strong>{option.name}</strong>
                <small>{option.description}</small>
              </span>
              <span aria-hidden="true" className="theme-check">✓</span>
            </label>
          ))}
        </fieldset>
        {storageError && <p className="settings-storage-error" role="status">{storageError}</p>}
      </section>

      <section aria-labelledby="account-heading" className="settings-section danger-zone">
        <div>
          <p className="eyebrow">Irreversible action</p>
          <h2 id="account-heading">Delete account</h2>
          <p className="muted">
            Permanently delete your account and saved teams. You will be signed out immediately.
          </p>
        </div>
        <form className="delete-account-form" onSubmit={handleDeleteAccount}>
          <label htmlFor="delete-confirmation">Type DELETE to confirm</label>
          <input
            autoComplete="off"
            id="delete-confirmation"
            onChange={(event) => setConfirmation(event.target.value)}
            value={confirmation}
          />
          <button
            className="button delete-button"
            disabled={deleting || confirmation !== "DELETE"}
            type="submit"
          >
            {deleting ? "Deleting account…" : "Delete my account"}
          </button>
        </form>
        {deleteError && <DismissibleNotice
          className="settings-delete-error"
          kind="error"
          onDismiss={() => setDeleteError(null)}
          role="alert"
        >
          {deleteError}
        </DismissibleNotice>}
      </section>
    </main>
  );
}
