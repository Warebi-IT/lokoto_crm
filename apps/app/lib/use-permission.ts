import { can, type Permission } from "@crm/auth/permissions";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/lib/trpc/client";

export function usePermission(permission: Permission): boolean {
	const trpc = useTRPC();
	const workspace = useQuery(trpc.workspace.get.queryOptions());

	return can(workspace.data?.viewerRole, permission);
}
