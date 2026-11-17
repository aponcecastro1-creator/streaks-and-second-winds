import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/hooks/use-install-prompt";

export function InstallAppButton() {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall) return null;
  return (
    <Button variant="progress" size="sm" onClick={install}>
      <Download />
      <span className="hidden sm:inline">Instalar app</span>
    </Button>
  );
}
