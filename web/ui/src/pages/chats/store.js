import { create } from "zustand";
import { toggleId } from "./logic.js";
// Transient UI state kept outside React components so opening a menu never re-renders the tabs or thread header.
export const useChatUi = create((set) => ({
  menu: null, selecting: false, selected: [], replyIds: {}, editIds: {}, dialog: null, notice: "",
  openMenu: (id, x, y, fromButton = false, picker = false) => set({ menu: { id, x, y, fromButton, picker } }),
  closeMenu: () => set({ menu: null }),
  startSelect: (id) => set({ selecting: true, selected: [id], menu: null }),
  toggleSelected: (id) => set((s) => { const selected = toggleId(s.selected, id); return { selected, selecting: selected.length ? true : s.selecting }; }),
  cancelSelect: () => set({ selecting: false, selected: [] }),
  setReply: (ch, id) => set((s) => ({ replyIds: { ...s.replyIds, [ch]: id }, editIds: { ...s.editIds, [ch]: null }, menu: null })),
  setEdit: (ch, id) => set((s) => ({ editIds: { ...s.editIds, [ch]: id }, replyIds: { ...s.replyIds, [ch]: null }, menu: null })),
  openDialog: (dialog) => set({ dialog, menu: null }),
  closeDialog: () => set({ dialog: null }),
  announce: (notice) => set({ notice }),
}));
export const drafts = {};
