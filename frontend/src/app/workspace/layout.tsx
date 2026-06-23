import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { GatewayOfflineFallback } from "@/components/workspace/gateway-offline-fallback";
import { AuthProvider } from "@/core/auth/AuthProvider";
import { getServerSideUser } from "@/core/auth/server";
import { assertNever } from "@/core/auth/types";

import { WorkspaceContent } from "./workspace-content";

export const dynamic = "force-dynamic";

// Allowlisted demo thread IDs for public case study pages.
// A server-side allowlist prevents ?mock=true from being used to
// bypass auth on arbitrary workspace URLs.
const DEMO_THREAD_IDS = new Set([
  "7cfa5f8f-a2f8-47ad-acbd-da7137baf990",
  "4f3e55ee-f853-43db-bfb3-7d1a411f03cb",
  "21cfea46-34bd-4aa6-9e1f-3009452fbeb9",
  "ad76c455-5bf9-4335-8517-fc03834ab828",
  "d3e5adaf-084c-4dd5-9d29-94f1d6bccd98",
  "3823e443-4e2b-4679-b496-a9506eae462b",
]);

export default async function WorkspaceLayout({
  children,
  searchParams,
}: Readonly<{
  children: React.ReactNode;
  searchParams: Promise<{ mock?: string }>;
}>) {
  const params = await searchParams;

  // Public case study demos bypass the auth guard ONLY when:
  // 1. ?mock=true is present, AND
  // 2. The URL matches /workspace/chats/<allowlisted-thread-id>
  //
  // This prevents ?mock=true from being used to skip auth on other
  // workspace routes (agents, settings, root, etc.).
  if (params?.mock === "true") {
    const headersList = await headers();
    const url = headersList.get("x-url") ?? headersList.get("referer") ?? "";
    const threadId = url.match(/\/workspace\/chats\/([^/?]+)/)?.[1];
    if (threadId && DEMO_THREAD_IDS.has(threadId)) {
      return <WorkspaceContent>{children}</WorkspaceContent>;
    }
  }

  const result = await getServerSideUser();

  switch (result.tag) {
    case "authenticated":
      return (
        <AuthProvider initialUser={result.user}>
          <WorkspaceContent>{children}</WorkspaceContent>
        </AuthProvider>
      );
    case "needs_setup":
      redirect("/setup");
    case "system_setup_required":
      redirect("/setup");
    case "unauthenticated":
      redirect("/login");
    case "gateway_unavailable":
      // GatewayOfflineFallback supplies the AuthProvider; WorkspaceContent
      // already mounts the banner inside its sidebar layout, so renderBanner
      // stays false here to avoid double-mounting.
      return (
        <GatewayOfflineFallback>
          <WorkspaceContent gatewayUnavailable>{children}</WorkspaceContent>
        </GatewayOfflineFallback>
      );
    case "config_error":
      throw new Error(result.message);
    default:
      assertNever(result);
  }
}
