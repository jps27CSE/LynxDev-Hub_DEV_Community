"use client";

import React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Global theme provider only.
 *
 * Clerk and the authenticated user sync live in the route groups that need
 * them (`(routes)` and `/admin`), so public routes can render without loading
 * Clerk's browser script or calling the user API. This provider stays in the
 * root layout because every route needs the theme and the site-notice banner
 * uses themed surfaces.
 */
function Provider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}

export default Provider;
