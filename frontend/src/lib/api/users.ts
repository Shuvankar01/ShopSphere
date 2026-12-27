import { api } from "./client";
import type { User } from "@/lib/types";

export const usersApi = {
  profile: () => api.get<User>("/api/users/profile"),
  updateProfile: (data: { full_name?: string; email?: string; phone?: string | null }) =>
    api.put<User>("/api/users/profile", data),
};
