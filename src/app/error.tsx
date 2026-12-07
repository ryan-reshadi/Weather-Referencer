"use client";

// The landing page resolves a session too, so failures outside the app group
// should land on the same error state instead of Next's default screen.
export { default } from "./(app)/error";
