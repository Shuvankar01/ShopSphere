import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 2, // 2 minutes stale time avoids excessive duplicate refetches
        gcTime: 1000 * 60 * 10, // 10 minutes cache retention
        refetchOnWindowFocus: false, // Prevents surprise background refetches on tab switch
        retry: 1, // Fast failure for broken requests without endless retries
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent", // Preload chunks when user hovers or focuses links
    defaultPreloadStaleTime: 1000 * 30, // 30s cache for preloaded routes
  });

  return router;
};
