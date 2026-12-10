import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
import { SkipLink } from "@/components/a11y/SkipLink";
import { RefreshProvider } from "@/compat/refresh";
import { RootShell, appRoutes } from "@/router/routes";
import "./globals.css";

const router = createBrowserRouter([{ element: <RootShell />, children: appRoutes }]);

createRoot(document.getElementById("root")!).render(
  <RefreshProvider>
    <SkipLink />
    <RouterProvider router={router} />
  </RefreshProvider>,
);
