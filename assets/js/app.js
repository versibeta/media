<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>media.fixweb.id — Dispatch Video &amp; Narasi</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="./assets/css/media-renderer.css" />
  <link rel="stylesheet" href="./assets/css/app.css" />
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <div class="header-left">
        <button id="btnDrawerToggle" class="icon-btn" type="button" aria-label="Buka menu navigasi" aria-expanded="false" aria-controls="sideDrawer">
          <span aria-hidden="true">☰</span>
        </button>
        <a class="brand" href="./">media.fixweb.id</a>
      </div>

      <div class="account-wrap">
        <button id="btnAccountToggle" class="account-trigger" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="accountDropdown" aria-label="Menu akun">
          <span id="accountIconLogin" class="account-signin-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="8" r="4"></circle>
              <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6"></path>
            </svg>
          </span>
          <span id="accountAvatarWrap" class="account-avatar-wrap hidden">
            <img id="accountAvatarImg" class="account-avatar hidden" alt="" referrerpolicy="no-referrer" />
            <span id="accountAvatarFallback" class="account-avatar account-avatar-fallback">U</span>
          </span>
          <span id="accountRoleBadge" class="role-badge hidden">Super User</span>
        </button>

        <div id="accountDropdown" class="dropdown-menu hidden" role="menu">
          <div class="dropdown-meta">
            <div id="accountName" class="dropdown-title">Tamu</div>
            <div id="accountSub" class="dropdown-sub">Belum masuk</div>
          </div>
          <div class="dropdown-sep"></div>
          <button id="menuActionLogin" class="dropdown-item" type="button" role="menuitem">Masuk</button>
          <button id="menuActionProfile" class="dropdown-item" type="button" role="menuitem">Profil</button>
          <button id="menuActionAdmin" class="dropdown-item hidden" type="button" role="menuitem">Redaksi</button>
          <button id="menuActionLogout" class="dropdown-item dropdown-danger hidden" type="button" role="menuitem">Keluar</button>
        </div>
      </div>
    </div>
  </header>

  <div id="drawerBackdrop" class="drawer-backdrop hidden"></div>
  <aside id="sideDrawer" class="side-drawer" aria-label="Menu navigasi">
    <div class="drawer-head">
      <strong>Navigasi</strong>
      <button id="btnDrawerClose" class="icon-btn" type="button" aria-label="Tutup menu">✕</button>
    </div>
    <div class="drawer-section">
      <div class="drawer-label">Kategori</div>
      <nav id="drawerCategories" class="drawer-nav"></nav>
    </div>
    <div id="drawerAdminSection" class="drawer-section hidden">
      <div class="drawer-label">Pengelola</div>
      <button id="btnDrawerAdmin" class="drawer-link" type="button">Panel Redaksi</button>
    </div>
  </aside>

  <main class="main-layout">
    <section id="profileModal" class="profile-card hidden" aria-label="Profil pengguna">
      <div class="profile-head">
        <h2>Profil Akun</h2>
        <button id="btnCloseProfile" class="btn-subtle" type="button">Tutup</button>
      </div>
      <div id="profileContent" class="muted">Silakan masuk untuk melihat profil.</div>
    </section>

    <section id="adminPanel" class="admin-panel hidden" aria-label="Panel Redaksi Super User"></section>

    <section id="newsFeed" class="feed" aria-live="polite">
      <div class="skeleton-card">Memuat edisi berita...</div>
    </section>
  </main>

  <script type="module" src="./assets/js/app.js"></script>
</body>
</html>
