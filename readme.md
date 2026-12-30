## Struktur Folder

<!-- TREE:START -->
```text
media/
├── .github/
│   └── workflows/          # Workflow GitHub Actions (build & deploy)
├── assets/
│   ├── css/
│   │   ├── app.css         # Layout utama, header, feed, responsif
│   │   └── media-renderer.css # Styling slot & embed media/video
│   └── js/
│       ├── app.js          # Entry point, auth UI, feed, modal edit
│       ├── admin-panel.js  # Moderasi berita & komentar
│       ├── comments-simple.js # Ambil, kirim, dan moderasi komentar
│       ├── media-editor.js # Deteksi & pratinjau sumber media
│       ├── media-renderer.js # Render player video/embed ke slot
│       └── supabase-client.js # Klien Supabase, sesi & profil
└── index.html              # Struktur halaman & meta Supabase
