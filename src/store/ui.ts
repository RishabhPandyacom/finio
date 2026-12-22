import { create } from 'zustand'

interface UI {
  palette: boolean
  addTx: boolean
  nav: boolean
  setPalette: (v: boolean) => void
  setAddTx: (v: boolean) => void
  setNav: (v: boolean) => void
}
export const useUI = create<UI>((set) => ({
  palette: false, addTx: false, nav: false,
  setPalette: (palette) => set({ palette }),
  setAddTx: (addTx) => set({ addTx }),
  setNav: (nav) => set({ nav }),
}))
