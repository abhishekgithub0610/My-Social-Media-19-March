import { createContext, use, useState } from "react";
import type { ChildrenType } from "@/types/component";
import { toggleDocumentAttribute } from "@/utils/layout";
import type {
  DialogControlType,
  LayoutOffcanvasStatesType,
  LayoutState,
  LayoutType,
  ThemeType,
} from "@/context";

const LayoutContext = createContext<LayoutType | undefined>(undefined);

function useLayoutContext() {
  const context = use(LayoutContext);
  if (context === undefined) {
    throw new Error("useLayoutContext must be used within an LayoutProvider");
  }
  return context;
}

const storageThemeKey = "SOCIAL_NEXTJS_THEME_KEY";

const themeAttributeKey = "data-bs-theme";

const LayoutProvider = ({ children }: ChildrenType) => {
  const getSavedTheme = (): LayoutState["theme"] => {
    const foundTheme = localStorage.getItem(storageThemeKey);

    const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)")
      .matches
      ? "dark"
      : "light";

    if (foundTheme) {
      if (foundTheme === "auto") {
        toggleDocumentAttribute(themeAttributeKey, preferredTheme);
        return preferredTheme;
      }
      toggleDocumentAttribute(themeAttributeKey, foundTheme);
      return foundTheme as ThemeType;
    }
    if (!foundTheme) localStorage.setItem(storageThemeKey, preferredTheme);
    return preferredTheme;
  };

  const INIT_STATE: LayoutState = {
    theme: getSavedTheme(),
  };

  const [settings, setSettings] = useState<LayoutState>(INIT_STATE);

  const [offcanvasStates, setOffcanvasStates] =
    useState<LayoutOffcanvasStatesType>({
      showMobileMenu: false,
      showStartOffcanvas: false,
    });

  const updateSettings = (_newSettings: Partial<LayoutState>) =>
    setSettings({ ...settings, ..._newSettings });

  const updateTheme = (newTheme: LayoutState["theme"]) => {
    const foundTheme = localStorage.getItem(themeAttributeKey);
    if (foundTheme !== newTheme) {
      toggleDocumentAttribute(themeAttributeKey, newTheme);
      localStorage.setItem(storageThemeKey, newTheme);
      updateSettings({ ...settings, theme: newTheme });
    }
  };

  const toggleMobileMenu: DialogControlType["toggle"] = () => {
    setOffcanvasStates((prev) => ({
      ...prev,
      showMobileMenu: !prev.showMobileMenu,
    }));
  };
  const toggleStartOffcanvas: DialogControlType["toggle"] = () => {
    setOffcanvasStates((prev) => ({
      ...prev,
      showStartOffcanvas: !prev.showStartOffcanvas,
    }));
  };
  const closeAllOffcanvas = () => {
    setOffcanvasStates((prev) => {
      if (
        !prev.showMobileMenu &&
        !prev.showStartOffcanvas
      ) {
        return prev;
      }

      return {
        showMobileMenu: false,
        showStartOffcanvas: false,
      };
    });
  };
  const mobileMenu: LayoutType["mobileMenu"] = {
    open: offcanvasStates.showMobileMenu,
    toggle: toggleMobileMenu,
  };

  const startOffcanvas: LayoutType["startOffcanvas"] = {
    open: offcanvasStates.showStartOffcanvas,
    toggle: toggleStartOffcanvas,
  };
  return (
    <LayoutContext.Provider
      value={{
        ...settings,
        updateTheme,
        mobileMenu,
        startOffcanvas,
        closeAllOffcanvas, // ✅ NEW: exposed helper
      }}
    >
      {children}
    </LayoutContext.Provider>
  );
};

export { LayoutProvider, useLayoutContext };
