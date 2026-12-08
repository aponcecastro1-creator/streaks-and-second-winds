import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { registerNativeAuthListener } from "./integrations/supabase/client";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined") {
    registerNativeAuthListener(() => {
      void queryClient.invalidateQueries();
      void router.navigate({ to: "/habitos", replace: true });
    });
  }

  return router;
};