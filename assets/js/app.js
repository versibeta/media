import { getSupabaseClient } from './supabase-client.js';
import { renderMediaIntoSlot } from './media-renderer.js';
import {
  detectMediaSource,
  openEditorModal,
  closeEditorModal,
} from './media-editor.js';
import { initAdminPanel, renderAdminSection } from './admin-panel.js';
import {
  fetchSimpleComments,
  postSimpleComment,
  setCommentStatus,
  updateSimpleComment,
  deleteSimpleComment,
} from './comments-simple.js';
