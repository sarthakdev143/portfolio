"use client";

import { ENDING_LINES } from "@/lib/copy";
import { useRole } from "@/components/role/RoleProvider";
import { cn } from "@/lib/utils";

// The closing line, written for the visitor's role (the explorer's until they pick one,
// which is also what the server renders). Task 14 sets it beside the host.

export default function EndingLine({ className }: { className?: string }) {
    const { role } = useRole();
    return <p className={cn("t-lede", className)}>{ENDING_LINES[role ?? "explorer"]}</p>;
}
