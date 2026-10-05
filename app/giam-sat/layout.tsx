import { SupervisionShell } from "@/components/supervision/supervision-shell";

export const dynamic = "force-dynamic";

export default function SupervisionLayout({ children }: LayoutProps<"/giam-sat">) {
  return <SupervisionShell>{children}</SupervisionShell>;
}
