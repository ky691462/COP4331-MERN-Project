import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Wordmark from './Wordmark';
import ThemeToggle from './ThemeToggle';
import { clearUser, getUser } from '../lib/auth';
import { PHONE, useMediaQuery } from '../lib/useMediaQuery';

// Top bar for the logged-in pages. `actions` adds buttons before Log out.
// On a phone the bar is one slim row: the logo, the actions (e.g. Leave game)
// and a Menu button. The name, light/dark switch and Log out open under it.
function TopBar({ actions }: { actions?: ReactNode }) {
  const navigate = useNavigate();
  const user = getUser();
  const phone = useMediaQuery(PHONE);
  const [menuOpen, setMenuOpen] = useState(false);

  function doLogout() {
    clearUser();
    navigate('/');
  }

  const who = user && <span>Logged in as <strong>{user.firstName} {user.lastName}</strong></span>;
  const logout = <button type="button" className="btn btn-ghost" onClick={doLogout}>Log out</button>;

  if (phone) {
    return (
      <header className="topbar topbar-slim">
        <div className="topbar-row">
          <Wordmark size="sm" />
          <div className="topbar-user">
            {actions}
            <button type="button" className="btn btn-ghost topbar-menu-btn"
              aria-expanded={menuOpen} aria-controls="topbar-menu" onClick={() => setMenuOpen(!menuOpen)}>
              <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
              <span className="sr-only">Menu</span>
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="topbar-menu" id="topbar-menu">
            {who}
            <div className="topbar-menu-buttons">
              <ThemeToggle />
              {logout}
            </div>
          </div>
        )}
      </header>
    );
  }

  return (
    <header className="topbar">
      <Wordmark size="sm" />
      <div className="topbar-user">
        {who}
        <ThemeToggle />
        {actions}
        {logout}
      </div>
    </header>
  );
}

export default TopBar;
