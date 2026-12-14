import { recoveryEnabled } from "@/lib/password-recovery";
import LoginClient from "./login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginClient showRecovery={recoveryEnabled()} />;
}
