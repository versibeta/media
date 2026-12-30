:root {
  --header-h: 60px;
}

body.drawer-open {
  overflow: hidden;
}

.site-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--header-h);
  z-index: 40;
  background: rgba(246, 245, 242, 0.94);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--rule);
}

.header-inner {
  max-width: 960px;
  height: 100%;
  margin: 0 auto;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.icon-btn {
  width: 38px;
  height: 38px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
}

.account-wrap {
  position: relative;
}

.account-trigger {
  height: 38px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 999px;
}

.account-signin-icon {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1;
}

.account-avatar-wrap {
  display: inline-flex;
  align-items: center;
}

.account-avatar {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.account-avatar-fallback {
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 0.74rem;
  font-weight: 700;
}

.role-badge {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--pin-bg);
  color: var(--pin-ink);
}

.dropdown-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  min-width: 220px;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 12px;
  box-shadow: 0 14px 32px rgba(20, 24, 31, 0.14);
  padding: 6px;
  z-index: 60;
}

.dropdown-meta {
  padding: 8px 10px;
}

.dropdown-title {
  font-size: 0.9rem;
  font-weight: 700;
}

.dropdown-sub {
  font-size: 0.78rem;
  color: var(--muted);
  word-break: break-all;
}

.dropdown-sep {
  height: 1px;
  background: var(--rule);
  margin: 4px 0;
}

.dropdown-item {
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  padding: 9px 10px;
  border-radius: 8px;
  font-size: 0.88rem;
  font-weight: 600;
}

.dropdown-item:hover:not(:disabled) {
  background: var(--surface-soft);
}

.dropdown-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.dropdown-danger {
  color: #9b1c1c;
}

.drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(20, 24, 31, 0.45);
  z-index: 50;
}

.side-drawer {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: min(290px, 84vw);
  background: var(--surface);
  border-right: 1px solid var(--rule);
  z-index: 55;
  transform: translateX(-100%);
  transition: transform 0.22s ease;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.side-drawer.open {
  transform: translateX(0);
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.drawer-label {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 8px;
}

.drawer-nav {
  display: grid;
  gap: 4px;
}

.drawer-link {
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  padding: 9px 12px;
  border-radius: 10px;
}

.drawer-link.active {
  background: var(--ink);
  color: var(--surface);
}

.main-layout {
  max-width: 820px;
  margin: 0 auto;
  padding: calc(var(--header-h) + 24px) 20px 56px;
}

.profile-card {
  margin-bottom: 24px;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius-card);
  padding: 20px;
}

.profile-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
