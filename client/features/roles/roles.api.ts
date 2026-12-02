import { z } from "zod";

import http from "@/lib/http";

import {
  RolePermissionsSchema,
  RoleSchema,
  RolesSchema,
  type RoleForm,
  type RoleInfoFormValues,
  type RoleListSort,
  type RolePermissionChanges,
  type RoleStatus,
} from "./roles.schema";

const rolesPath = "/role";

function rolePath(id: string) {
  return `${rolesPath}/${encodeURIComponent(id)}`;
}

export const rolesApiRequest = {
  async list(signal: AbortSignal, sort?: RoleListSort) {
    const path = sort ? `${rolesPath}?${new URLSearchParams(sort)}` : rolesPath;
    const { payload } = await http.getAuthenticated(path, { signal });

    return RolesSchema.parse(payload);
  },

  async detail(id: string, signal?: AbortSignal) {
    const { payload } = await http.getAuthenticated(rolePath(id), { signal });

    return RoleSchema.parse(payload);
  },

  async permissions(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${rolesPath}/permissions`,
      {
        signal,
      },
    );

    return RolePermissionsSchema.parse(payload);
  },

  async create(form: RoleForm) {
    const { payload } = await http.post(rolesPath, form);

    return RoleSchema.parse(payload);
  },

  async update(id: string, changes: RoleInfoFormValues) {
    const { payload } = await http.patch(rolePath(id), changes);

    return RoleSchema.parse(payload);
  },

  async updatePermissions(id: string, changes: RolePermissionChanges) {
    const grantPermissions: string[] = [];
    const revokePermissions: string[] = [];

    for (const [permission, granted] of changes) {
      const permissions = granted ? grantPermissions : revokePermissions;
      permissions.push(permission);
    }

    const { payload } = await http.patch(rolePath(id), {
      grantPermissions,
      revokePermissions,
    });

    return RoleSchema.parse(payload);
  },

  async setStatus(input: { ids: string[]; status: RoleStatus }) {
    const { payload } = await http.patch(`${rolesPath}/status`, input);

    return z.object({ updatedCount: z.int().nonnegative() }).parse(payload);
  },

  async delete(id: string) {
    const { payload } = await http.delete(rolePath(id));

    return z.string().parse(payload);
  },
};
