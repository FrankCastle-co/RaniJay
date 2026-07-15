# RaniJay Project Conventions

This document captures the visual, technical, and structural guidelines of the RaniJay Algeria Queue Management System to maintain consistent design craftsmanship in future sessions.

## 🎨 Visual Identity & Theme Palette
Always adhere strictly to the following custom color palette:
*   **Primary Plum (`#321E48`)** (`bg-brand-primary`, `text-brand-primary`): Used for dominant layouts, primary navigation headers, and hero card panels.
*   **Secondary Slate (`#43637E`)** (`bg-brand-secondary`, `text-brand-secondary`): Used for secondary buttons, information bars, and inactive filters.
*   **Accent Turquoise (`#65DCD5`)** (`bg-brand-accent`, `text-brand-accent`): Used for active highlights, progress indicators, charts, borders, and interactive indicators.
*   **Light Mint (`#D9FFF4`)** (`bg-brand-light`): Used for soft badge backgrounds and pill selections.

## 🌐 Multilingual (FR / AR) & RTL Design Patterns
RaniJay supports **French** and **Arabic** language toggles:
1.  **Cairo Font Pairing**: The document body should load the Google Font `Cairo` alongside `Inter`. When the state is set to `ar`, the page structure must trigger Cairo styling and RTL support.
2.  **RTL container wrappers**: Main views and headers use `<div dir={lang === "ar" ? "rtl" : "ltr"}>` to ensure correct right-to-left element alignments, spacing, and flex-row direction reversal.
3.  **Bilingual dictionaries**: All labels must be populated from `/src/translations.ts` instead of writing hardcoded text.

## 🤖 AI Assistance & Chat Grounding
*   The `AIChat` widget uses server-side Gemini API endpoints.
*   Always preserve the contextual grounding instructions so that the assistant correctly acts as a RaniJay customer support agent rather than a generic model.
